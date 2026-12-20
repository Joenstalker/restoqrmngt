import "server-only";

import { connection } from "next/server";
import type {
  MenuCategory,
  MenuItem,
  PublicTableSummary,
  RestaurantSettings,
} from "@/lib/menu/types";
import {
  DEFAULT_CUSTOMER_GUIDE_STEPS,
  DEFAULT_WEEKLY_SCHEDULE,
  normalizeGuideSteps,
  normalizeWeeklySchedule,
} from "@/lib/restaurant/schedule";
import { createClient } from "@/lib/supabase/server";

const fallbackSettings: RestaurantSettings = {
  id: 1,
  restaurant_name: "Restaurant",
  tagline: "Good food, one tap away.",
  hero_description:
    "Browse our live menu below, check available tables, and scan your staff-confirmed table QR code to start ordering.",
  announcement_text: null,
  menu_section_title: "Our menu",
  menu_section_subtitle:
    "Freshly prepared dishes and current prices. Ask staff to assign your table to place an order.",
  customer_guide_enabled: true,
  customer_guide_steps: DEFAULT_CUSTOMER_GUIDE_STEPS,
  logo_path: null,
  logo_url: null,
  address: "Malaybalay City, Bukidnon",
  contact_phone: null,
  contact_email: null,
  operating_hours: "Daily · 10:00 AM – 9:00 PM",
  weekly_schedule: DEFAULT_WEEKLY_SCHEDULE,
  currency: "PHP",
  timezone: "Asia/Manila",
  service_charge_type: "none",
  service_charge_value: 0,
  qr_idle_expiry_minutes: 30,
};

function getMenuImageUrl(
  supabase: Awaited<ReturnType<typeof createClient>>,
  path: string | null,
): string | null {
  if (!path) {
    return null;
  }
  const { data } = supabase.storage.from("menu-images").getPublicUrl(path);
  return data.publicUrl;
}

export async function getRestaurantSettings(): Promise<RestaurantSettings> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("restaurant_settings")
    .select(
      "id, restaurant_name, tagline, hero_description, announcement_text, menu_section_title, menu_section_subtitle, customer_guide_enabled, customer_guide_steps, logo_path, address, contact_phone, contact_email, operating_hours, weekly_schedule, currency, timezone, service_charge_type, service_charge_value, qr_idle_expiry_minutes",
    )
    .eq("id", 1)
    .maybeSingle();

  if (error || !data) {
    return fallbackSettings;
  }

  return {
    id: data.id,
    restaurant_name: data.restaurant_name,
    tagline: data.tagline,
    hero_description:
      data.hero_description ?? fallbackSettings.hero_description,
    announcement_text: data.announcement_text ?? null,
    menu_section_title:
      data.menu_section_title ?? fallbackSettings.menu_section_title,
    menu_section_subtitle:
      data.menu_section_subtitle ?? fallbackSettings.menu_section_subtitle,
    customer_guide_enabled:
      typeof data.customer_guide_enabled === "boolean"
        ? data.customer_guide_enabled
        : true,
    customer_guide_steps: normalizeGuideSteps(data.customer_guide_steps),
    logo_path: data.logo_path,
    logo_url: getMenuImageUrl(supabase, data.logo_path),
    address: data.address,
    contact_phone: data.contact_phone,
    contact_email: data.contact_email,
    operating_hours: data.operating_hours,
    weekly_schedule: normalizeWeeklySchedule(data.weekly_schedule),
    currency: "PHP",
    timezone: data.timezone,
    service_charge_type: data.service_charge_type,
    service_charge_value: Number(data.service_charge_value ?? 0),
    qr_idle_expiry_minutes: Number(data.qr_idle_expiry_minutes ?? 30),
  };
}

export async function getMenuData(options: { includeInactive: boolean }): Promise<{
  categories: MenuCategory[];
  items: MenuItem[];
}> {
  await connection();
  const supabase = await createClient();

  let catQuery = supabase
    .from("categories")
    .select("id, name, slug, sort_order, is_active")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (!options.includeInactive) {
    catQuery = catQuery.eq("is_active", true);
  }

  let itemQuery = supabase
    .from("menu_items")
    .select(
      "id, category_id, name, description, price, image_path, is_available, is_active, sort_order",
    )
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (!options.includeInactive) {
    itemQuery = itemQuery.eq("is_active", true).eq("is_available", true);
  }

  const [
    { data: rawCategories, error: catError },
    { data: rawItems, error: itemError },
  ] = await Promise.all([catQuery, itemQuery]);

  if (catError) {
    console.error("[getMenuData] categories error:", catError.message);
  }
  if (itemError) {
    console.error("[getMenuData] menu_items error:", itemError.message);
  }

  const categories: MenuCategory[] = rawCategories ?? [];
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const items: MenuItem[] = (rawItems ?? []).map((item) => ({
    id: item.id,
    category_id: item.category_id,
    category_name: categoryMap.get(item.category_id) ?? "Uncategorized",
    name: item.name,
    description: item.description,
    price: Number(item.price),
    image_path: item.image_path,
    image_url: getMenuImageUrl(supabase, item.image_path),
    is_available: item.is_available,
    is_active: item.is_active,
    sort_order: item.sort_order,
  }));

  return { categories, items };
}

export async function getPublicAvailableTables(): Promise<PublicTableSummary[]> {
  await connection();
  const supabase = await createClient();

  await supabase.rpc("release_expired_table_sessions").then(
    () => undefined,
    () => undefined,
  );

  const { data: boardData, error: boardError } = await supabase.rpc(
    "get_public_table_status_board",
  );

  if (!boardError && Array.isArray(boardData)) {
    return boardData.map((row) => ({
      id: row.id,
      table_number: row.table_number,
      status: row.status,
    }));
  }

  const { data } = await supabase
    .from("restaurant_tables")
    .select("id, table_number")
    .eq("status", "available")
    .order("table_number", { ascending: true });

  return (data ?? []).map((row) => ({
    id: row.id,
    table_number: row.table_number,
    status: "available" as const,
  }));
}
