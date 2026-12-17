import type {
  CustomerGuideStep,
  WeeklySchedule,
} from "@/lib/restaurant/schedule";

export type ServiceChargeType = "none" | "percentage" | "fixed";

export type RestaurantSettings = {
  id: number;
  restaurant_name: string;
  tagline: string;
  hero_description: string;
  announcement_text: string | null;
  menu_section_title: string;
  menu_section_subtitle: string;
  customer_guide_enabled: boolean;
  customer_guide_steps: CustomerGuideStep[];
  logo_path: string | null;
  logo_url: string | null;
  address: string;
  contact_phone: string | null;
  contact_email: string | null;
  operating_hours: string;
  weekly_schedule: WeeklySchedule;
  currency: "PHP";
  timezone: string;
  service_charge_type: ServiceChargeType;
  service_charge_value: number;
  qr_idle_expiry_minutes: number;
};

export type MenuCategory = {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
  is_active: boolean;
};

export type MenuItem = {
  id: string;
  category_id: string;
  category_name: string;
  name: string;
  description: string | null;
  price: number;
  image_path: string | null;
  image_url: string | null;
  is_available: boolean;
  is_active: boolean;
  sort_order: number;
};

export type PublicTableSummary = {
  id: string;
  table_number: string;
  status?: "available" | "occupied" | "cleaning";
};
