import "server-only";

import { connection } from "next/server";
import type {
  MenuCategory,
  MenuItem,
  PublicTableSummary,
  RestaurantSettings,
} from "@/lib/menu/types";
import { createClient } from "@/lib/supabase/server";

const fallbackSettings: RestaurantSettings = {
  id: 1,
  restaurant_name: "Restaurant",
  tagline: "Good food, one tap away.",
  logo_path: null,
  logo_url: null,
  address: "Malaybalay City, Bukidnon",
  contact_phone: null,
  contact_email: null,
  operating_hours: "Daily · 10:00 AM – 9:00 PM",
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
      "id, restaurant_name, tagline, logo_path, address, contact_phone, contact_email, operating_hours, currency, timezone, service_charge_type, service_charge_value, qr_idle_expiry_minutes",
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
    logo_path: data.logo_path,
    logo_url: getMenuImageUrl(supabase, data.logo_path),
    address: data.address,
    contact_phone: data.contact_phone,
    contact_email: data.contact_email,
    operating_hours: data.operating_hours,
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

  const [{ data: rawCategories }, { data: rawItems }] = await Promise.all([
    catQuery,
    itemQuery,
  ]);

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
  const { data } = await supabase
    .from("restaurant_tables")
    .select("id, table_number")
    .eq("status", "available")
    .order("table_number", { ascending: true });

  return data ?? [];
}
