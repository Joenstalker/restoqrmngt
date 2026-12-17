begin;

grant select (
  id,
  restaurant_name,
  tagline,
  hero_description,
  announcement_text,
  menu_section_title,
  menu_section_subtitle,
  customer_guide_enabled,
  customer_guide_steps,
  logo_path,
  address,
  contact_phone,
  contact_email,
  operating_hours,
  weekly_schedule,
  currency,
  timezone,
  service_charge_type,
  service_charge_value,
  qr_idle_expiry_minutes
) on public.restaurant_settings to anon, authenticated;

grant update (
  restaurant_name,
  tagline,
  hero_description,
  announcement_text,
  menu_section_title,
  menu_section_subtitle,
  customer_guide_enabled,
  customer_guide_steps,
  logo_path,
  address,
  contact_phone,
  contact_email,
  operating_hours,
  weekly_schedule,
  timezone,
  service_charge_type,
  service_charge_value,
  qr_idle_expiry_minutes,
  updated_by
) on public.restaurant_settings to authenticated;

commit;
