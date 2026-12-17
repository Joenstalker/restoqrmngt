begin;

alter table public.restaurant_settings
  add column if not exists weekly_schedule jsonb not null default '{
    "mon": { "is_open": true, "open_time": "10:00", "close_time": "21:00" },
    "tue": { "is_open": true, "open_time": "10:00", "close_time": "21:00" },
    "wed": { "is_open": true, "open_time": "10:00", "close_time": "21:00" },
    "thu": { "is_open": true, "open_time": "10:00", "close_time": "21:00" },
    "fri": { "is_open": true, "open_time": "10:00", "close_time": "21:00" },
    "sat": { "is_open": true, "open_time": "10:00", "close_time": "21:00" },
    "sun": { "is_open": true, "open_time": "10:00", "close_time": "21:00" }
  }'::jsonb
    check (jsonb_typeof(weekly_schedule) = 'object'),
  add column if not exists hero_description text not null default 'Browse our live menu below, check available tables, and scan your staff-confirmed table QR code to start ordering.'
    check (char_length(btrim(hero_description)) <= 400),
  add column if not exists announcement_text text
    check (announcement_text is null or char_length(btrim(announcement_text)) <= 240),
  add column if not exists menu_section_title text not null default 'Our menu'
    check (char_length(btrim(menu_section_title)) between 1 and 80),
  add column if not exists menu_section_subtitle text not null default 'Freshly prepared dishes and current prices. Ask staff to assign your table to place an order.'
    check (char_length(btrim(menu_section_subtitle)) <= 300),
  add column if not exists customer_guide_enabled boolean not null default true,
  add column if not exists customer_guide_steps jsonb not null default '[
    { "title": "Browse menu & open tables", "description": "Check available tables and explore our dishes before you sit." },
    { "title": "Ask staff to seat you", "description": "Approach reception to confirm your table assignment and get your table QR." },
    { "title": "Scan QR & place orders", "description": "Everyone at your table can scan the QR to add dishes to the shared order." },
    { "title": "Track & settle your bill", "description": "Watch kitchen updates live and pay at reception when you are ready." }
  ]'::jsonb
    check (jsonb_typeof(customer_guide_steps) = 'array');

commit;
