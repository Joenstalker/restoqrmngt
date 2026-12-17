"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  Clock3,
  Compass,
  ConciergeBell,
  LogIn,
  Mail,
  MapPin,
  Minus,
  Phone,
  Plus,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { FeaturedMenuCarousel } from "@/components/customer/featured-menu-carousel";
import { MenuItemModal } from "@/components/customer/menu-item-modal";
import { SiteFooter } from "@/components/system/site-footer";
import { Button } from "@/components/ui/button";
import type {
  MenuCategory,
  MenuItem,
  PublicTableSummary,
  RestaurantSettings,
} from "@/lib/menu/types";
import type { ActiveGuestSession } from "@/lib/orders/types";
import {
  DAY_LABELS,
  DAY_ORDER,
  formatTime12h,
  getRestaurantOpenStatus,
  type RestaurantOpenStatus,
} from "@/lib/restaurant/schedule";
import { createClient } from "@/lib/supabase/browser";

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export default function CustomerMenuPreview({
  settings,
  categories,
  items,
  availableTables,
  activeSession,
}: {
  settings: RestaurantSettings;
  categories: MenuCategory[];
  items: MenuItem[];
  availableTables: PublicTableSummary[];
  activeSession: ActiveGuestSession | null;
}) {
  const router = useRouter();
  const [activeCategory, setActiveCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [serveLater, setServeLater] = useState<Record<string, boolean>>({});
  const [orderNotes, setOrderNotes] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const submissionIdRef = useRef<string | null>(null);
  const [cartExpanded, setCartExpanded] = useState(false);
  const [hoursOpen, setHoursOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [openStatus, setOpenStatus] = useState<RestaurantOpenStatus | null>(null);
  const [loginMenuOpen, setLoginMenuOpen] = useState(false);
  const loginMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("public-menu-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "menu_items" },
        () => router.refresh(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "categories" },
        () => router.refresh(),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "restaurant_settings" },
        () => router.refresh(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [router]);

  useEffect(() => {
    const updateStatus = () => {
      setOpenStatus(
        getRestaurantOpenStatus(settings.weekly_schedule, settings.timezone),
      );
    };
    updateStatus();
    const timer = window.setInterval(updateStatus, 60_000);
    return () => window.clearInterval(timer);
  }, [settings.weekly_schedule, settings.timezone]);

  useEffect(() => {
    if (!loginMenuOpen) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      if (
        loginMenuRef.current &&
        !loginMenuRef.current.contains(event.target as Node)
      ) {
        setLoginMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setLoginMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [loginMenuOpen]);

  const categoryTabs = useMemo(
    () => ["All", ...categories.map((category) => category.name)],
    [categories],
  );

  const visibleItems = useMemo(() => {
    const query = search.trim().toLowerCase();

    return items.filter((item) => {
      const matchesCategory =
        activeCategory === "All" || item.category_name === activeCategory;
      const matchesSearch =
        query.length === 0 ||
        `${item.name} ${item.description ?? ""}`.toLowerCase().includes(query);

      return matchesCategory && matchesSearch;
    });
  }, [items, activeCategory, search]);

  const featuredItem = items.find((item) => Boolean(item.image_url)) ?? items[0] ?? null;

  const cartItems = items.filter((item) => (cart[item.id] ?? 0) > 0);
  const cartCount = Object.values(cart).reduce((total, quantity) => total + quantity, 0);
  const cartTotal = cartItems.reduce(
    (total, item) => total + item.price * (cart[item.id] ?? 0),
    0,
  );

  function changeQuantity(itemId: string, change: number) {
    submissionIdRef.current = null;
    setCart((currentCart) => {
      const nextQuantity = (currentCart[itemId] ?? 0) + change;
      const nextCart = { ...currentCart };

      if (nextQuantity <= 0) {
        delete nextCart[itemId];
      } else {
        nextCart[itemId] = nextQuantity;
      }

      return nextCart;
    });
  }

  function openOrderReview() {
    if (!activeSession || cartItems.length === 0) {
      return;
    }
    setReviewOpen(true);
  }

  function cancelCartOrder() {
    submissionIdRef.current = null;
    setCart({});
    setServeLater({});
    setOrderNotes("");
    setReviewOpen(false);
    setCartExpanded(false);
  }

  async function placeOrder() {
    if (!activeSession || cartItems.length === 0 || submittingOrder) {
      return;
    }

    if (!submissionIdRef.current) {
      submissionIdRef.current = crypto.randomUUID();
    }

    setSubmittingOrder(true);
    const supabase = createClient();
    const { data: orderId, error } = await supabase.rpc("create_guest_order", {
      p_session_id: activeSession.sessionId,
      p_client_submission_id: submissionIdRef.current,
      p_items: cartItems.map((item) => ({
        menu_item_id: item.id,
        quantity: cart[item.id],
        serve_timing: serveLater[item.id] ? "later" : "now",
      })),
      p_notes: orderNotes.trim() || null,
    });

    if (error) {
      setSubmittingOrder(false);
      await Swal.fire({
        icon: "error",
        title: "Unable to place order",
        text: error.message || "Please try again or ask restaurant staff.",
      });
      return;
    }

    let orderRef = "";
    if (orderId) {
      const { data: created } = await supabase
        .from("orders")
        .select("order_ref")
        .eq("id", orderId)
        .maybeSingle();
      orderRef = created?.order_ref ?? "";
    }

    setSubmittingOrder(false);
    submissionIdRef.current = null;
    setCart({});
    setServeLater({});
    setOrderNotes("");
    setReviewOpen(false);
    setCartExpanded(false);

    await Swal.fire({
      icon: "success",
      title: orderRef ? `Order sent · ${orderRef}` : "Order sent to reception",
      text: `Your order for Table ${activeSession.tableNumber} is awaiting reception confirmation.`,
      confirmButtonText: "Track order & receipt",
    });
    router.push("/table");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen flex-col overflow-hidden">
      {settings.announcement_text ? (
        <div className="border-b border-[#b46b33]/20 bg-[#f6ebd9] px-4 py-2 text-center text-xs font-medium text-[#5c3515]">
          {settings.announcement_text}
        </div>
      ) : null}
      {activeSession ? (
        <div className="border-b border-emerald-900/15 bg-[#263d32] px-4 py-2.5 text-center text-xs font-medium text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 aria-hidden="true" size={14} className="text-emerald-300" />
              Dining at <strong>Table {activeSession.tableNumber}</strong>
            </span>
            <Link
              href="/table"
              className="underline underline-offset-4 hover:text-emerald-200"
            >
              Track my orders
            </Link>
          </div>
        </div>
      ) : null}

      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" className="flex items-center gap-3" aria-label={settings.restaurant_name}>
          <span
            className={`grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl sm:size-14 ${
              settings.logo_url
                ? "border border-[#263d32]/15 bg-white p-1 shadow-sm"
                : "bg-[#263d32] text-white"
            }`}
          >
            {settings.logo_url ? (
              <img
                src={settings.logo_url}
                alt={settings.restaurant_name}
                className="size-full object-contain"
              />
            ) : (
              <UtensilsCrossed aria-hidden="true" size={20} />
            )}
          </span>
          <span>
            <span className="block text-base font-bold tracking-tight text-[#263d32] sm:text-lg">
              {settings.restaurant_name}
            </span>
            <span className="block text-xs text-muted-foreground">Digital menu</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-8 text-sm text-muted-foreground sm:flex">
          <FeaturedMenuCarousel items={items} onSelectItem={setSelectedItem} />

      {settings.customer_guide_enabled &&
          settings.customer_guide_steps.length > 0 ? (
            <a className="transition-colors hover:text-foreground" href="#guide">
              How to order
            </a>
          ) : null}
          <a className="transition-colors hover:text-foreground" href="#tables">
            Table availability
          </a>
          <a className="transition-colors hover:text-foreground" href="#menu">
            Menu
          </a>
        </nav>

        <div className="flex items-center gap-2.5">
          <div className="relative" ref={loginMenuRef}>
            <button
              type="button"
              onClick={() => setLoginMenuOpen((open) => !open)}
              aria-expanded={loginMenuOpen}
              aria-haspopup="menu"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white px-4 text-sm font-medium text-[#263d32] transition-colors hover:bg-secondary"
            >
              <LogIn aria-hidden="true" size={16} />
              <span>Login</span>
              <ChevronDown
                aria-hidden="true"
                size={14}
                className={`transition-transform ${loginMenuOpen ? "rotate-180" : ""}`}
              />
            </button>

            {loginMenuOpen && (
              <div
                role="menu"
                aria-label="Staff and admin login"
                className="absolute right-0 z-30 mt-2 w-64 rounded-2xl border border-border bg-white p-2 shadow-[0_20px_50px_-20px_rgba(38,61,50,0.35)]"
              >
                <p className="px-3 py-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Sign in as
                </p>
                <Link
                  href="/login?portal=admin"
                  role="menuitem"
                  onClick={() => setLoginMenuOpen(false)}
                  className="flex items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-secondary"
                >
                  <ShieldCheck
                    aria-hidden="true"
                    size={18}
                    className="mt-0.5 shrink-0 text-[#263d32]"
                  />
                  <span>
                    <span className="block text-sm font-medium text-[#263d32]">
                      Admin
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      Staff, menu &amp; system management
                    </span>
                  </span>
                </Link>
                <Link
                  href="/login?portal=staff"
                  role="menuitem"
                  onClick={() => setLoginMenuOpen(false)}
                  className="flex items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-secondary"
                >
                  <ConciergeBell
                    aria-hidden="true"
                    size={18}
                    className="mt-0.5 shrink-0 text-[#b46b33]"
                  />
                  <span>
                    <span className="block text-sm font-medium text-[#263d32]">
                      Staff — Reception
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      Tables, sessions &amp; billing
                    </span>
                  </span>
                </Link>
                <Link
                  href="/login?portal=kitchen"
                  role="menuitem"
                  onClick={() => setLoginMenuOpen(false)}
                  className="flex items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-secondary"
                >
                  <ChefHat
                    aria-hidden="true"
                    size={18}
                    className="mt-0.5 shrink-0 text-[#526557]"
                  />
                  <span>
                    <span className="block text-sm font-medium text-[#263d32]">
                      Staff — Kitchen
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      Incoming orders &amp; preparation
                    </span>
                  </span>
                </Link>
              </div>
            )}
          </div>

          <a
            className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white px-4 text-sm font-medium transition-colors hover:bg-secondary"
            href="#menu"
            aria-label={`View menu and cart, ${cartCount} items in cart`}
          >
            <ShoppingBag aria-hidden="true" size={16} />
            <span className="hidden sm:inline">Your order</span>
            <span className="grid size-5 place-items-center rounded-full bg-[#263d32] text-[11px] text-white">
              {cartCount}
            </span>
          </a>
        </div>
      </header>

      <section className="mx-auto grid w-full max-w-7xl gap-10 px-5 pb-14 pt-8 sm:px-8 md:grid-cols-[1.2fr_0.8fr] md:items-center md:gap-16 md:pb-20 md:pt-12">
        <div>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHoursOpen((open) => !open)}
              aria-expanded={hoursOpen}
              className="inline-flex items-center gap-2 rounded-full border border-[#263d32]/15 bg-white/85 px-3.5 py-1.5 text-xs font-medium text-[#263d32] transition-colors hover:bg-white"
            >
              <span
                className={`size-2 rounded-full ${
                  openStatus
                    ? openStatus.isOpen
                      ? "bg-emerald-600"
                      : "bg-amber-600"
                    : "bg-[#d78a42]"
                }`}
              />
              {openStatus ? (
                <>
                  <span className="font-semibold">{openStatus.statusLabel}</span>
                  <span className="text-muted-foreground">
                    · {openStatus.detailLabel}
                  </span>
                </>
              ) : (
                <span>{settings.operating_hours}</span>
              )}
              <ChevronDown
                aria-hidden="true"
                size={13}
                className={`text-muted-foreground transition-transform ${
                  hoursOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            {openStatus ? (
              <span className="text-xs text-muted-foreground">
                {settings.operating_hours}
              </span>
            ) : null}
          </div>

          {hoursOpen ? (
            <div className="mb-6 max-w-md rounded-2xl border border-[#263d32]/12 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold tracking-wider text-[#b46b33] uppercase">
                Opening days &amp; hours
              </p>
              <ul className="mt-2.5 divide-y divide-border text-xs">
                {DAY_ORDER.map((day) => {
                  const entry = settings.weekly_schedule[day];
                  const isToday = openStatus?.todayKey === day;
                  return (
                    <li
                      key={day}
                      className={`flex items-center justify-between py-1.5 ${
                        isToday ? "font-semibold text-[#263d32]" : "text-muted-foreground"
                      }`}
                    >
                      <span>
                        {DAY_LABELS[day].full}
                        {isToday ? " (Today)" : ""}
                      </span>
                      <span>
                        {entry.is_open
                          ? `${formatTime12h(entry.open_time)} – ${formatTime12h(entry.close_time)}`
                          : "Closed"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          <h1 className="max-w-2xl text-5xl leading-[1.05] font-semibold tracking-[-0.055em] text-[#263d32] sm:text-6xl lg:text-7xl">
            {settings.tagline}
          </h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-muted-foreground sm:text-lg">
            {settings.hero_description}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5">
              <MapPin aria-hidden="true" size={16} className="text-[#b46b33]" />
              {settings.address}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5">
              <Clock3 aria-hidden="true" size={16} className="text-[#b46b33]" />
              {availableTables.length}{" "}
              {availableTables.length === 1 ? "table" : "tables"} available
            </span>
            {settings.contact_phone ? (
              <a
                href={`tel:${settings.contact_phone}`}
                className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 transition-colors hover:text-[#263d32]"
              >
                <Phone aria-hidden="true" size={15} className="text-[#b46b33]" />
                {settings.contact_phone}
              </a>
            ) : null}
            {settings.contact_email ? (
              <a
                href={`mailto:${settings.contact_email}`}
                className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 transition-colors hover:text-[#263d32]"
              >
                <Mail aria-hidden="true" size={15} className="text-[#b46b33]" />
                {settings.contact_email}
              </a>
            ) : null}
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#263d32] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#385746]"
              href="#menu"
            >
              Explore Our Menu
              <ArrowDown aria-hidden="true" size={16} />
            </a>
            <a
              className="inline-flex h-11 items-center gap-2 rounded-full border border-[#263d32]/20 bg-white px-5 text-sm font-semibold text-[#263d32] transition-colors hover:bg-secondary"
              href={
                settings.customer_guide_enabled &&
                settings.customer_guide_steps.length > 0
                  ? "#guide"
                  : "#tables"
              }
            >
              About Our Restaurant
            </a>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-md">
          <div className="absolute -right-4 -top-5 size-24 rounded-full bg-[#e6b77c]/40 blur-2xl" />
          <div className="absolute -bottom-5 -left-4 size-28 rounded-full bg-[#a7b49b]/50 blur-2xl" />
          <div className="relative overflow-hidden rounded-[2rem] bg-[#e9e5d8] p-5 shadow-[0_24px_70px_-35px_rgba(38,61,50,0.5)] sm:p-7">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-[0.16em] text-[#526557] uppercase">
                {featuredItem ? featuredItem.category_name : "Chef's kitchen"}
              </span>
              <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-medium text-[#526557]">
                {featuredItem ? pesoFormatter.format(featuredItem.price) : "Dine-in"}
              </span>
            </div>
            <div className="relative mt-5 grid aspect-[1.1] place-items-center overflow-hidden rounded-[1.5rem] bg-[radial-gradient(ellipse_at_50%_45%,#fff5dc_0%,#d8c28e_48%,#71836a_100%)]">
              {featuredItem?.image_url ? (
                <img
                  src={featuredItem.image_url}
                  alt={featuredItem.name}
                  className="size-full object-cover"
                />
              ) : settings.logo_url ? (
                <div className="grid size-40 place-items-center overflow-hidden rounded-3xl border border-[#263d32]/10 bg-white p-3.5 shadow-[0_14px_35px_-12px_rgba(38,61,50,0.35)] sm:size-48">
                  <img
                    src={settings.logo_url}
                    alt={settings.restaurant_name}
                    className="size-full object-contain"
                  />
                </div>
              ) : (
                <UtensilsCrossed
                  aria-hidden="true"
                  size={48}
                  className="text-[#263d32]/70"
                />
              )}
            </div>
            <div className="flex items-end justify-between gap-4 pt-5">
              <div>
                <p className="font-serif text-2xl text-[#263d32]">
                  {featuredItem ? featuredItem.name : "A seat at the table"}
                </p>
                <p className="mt-1 text-sm text-[#667366]">
                  {featuredItem?.description || "Browse, choose, and enjoy."}
                </p>
              </div>
              <a
                href="#menu"
                aria-label="Jump to menu"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-[#263d32] text-white"
              >
                <ArrowRight aria-hidden="true" size={18} />
              </a>
            </div>
          </div>
        </div>
      </section>

      <section
        id="tables"
        className="border-y border-[#263d32]/10 bg-[#efeee6] px-5 py-7 sm:px-8"
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-[#263d32]">Table availability</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {availableTables.length > 0
                ? "Currently open tables ready for staff seating:"
                : "All tables are currently occupied or being cleaned."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {availableTables.map((table) => (
              <span
                key={table.id}
                className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#263d32]"
              >
                <span className="size-2 rounded-full bg-emerald-600" />
                Table {table.table_number}
              </span>
            ))}
          </div>
        </div>
      </section>

      <FeaturedMenuCarousel items={items} onSelectItem={setSelectedItem} />

      {settings.customer_guide_enabled &&
      settings.customer_guide_steps.length > 0 ? (
        <section
          id="guide"
          className="mx-auto w-full max-w-7xl px-5 py-12 sm:px-8"
        >
          <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-[#b46b33] uppercase">
            <Compass aria-hidden="true" size={14} />
            Customer guide
          </div>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#263d32] sm:text-3xl">
            How to dine &amp; order
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {settings.customer_guide_steps.map((step, index) => (
              <div
                key={`${index}-${step.title}`}
                className="rounded-2xl border border-[#263d32]/10 bg-white p-5"
              >
                <span className="grid size-8 place-items-center rounded-full bg-[#263d32] text-xs font-semibold text-white">
                  {index + 1}
                </span>
                <h3 className="mt-4 font-semibold text-[#263d32]">
                  {step.title}
                </h3>
                {step.description ? (
                  <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                    {step.description}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section
        id="menu"
        className="mx-auto w-full max-w-7xl flex-1 px-5 pb-20 pt-10 sm:px-8 sm:pt-14"
      >
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-[#b46b33] uppercase">
              From the kitchen
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#263d32] sm:text-4xl">
              {settings.menu_section_title}
            </h2>
            {settings.menu_section_subtitle ? (
              <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
                {settings.menu_section_subtitle}
              </p>
            ) : null}
          </div>
          <label className="relative block w-full md:max-w-xs">
            <Search
              aria-hidden="true"
              size={17}
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground"
            />
            <span className="sr-only">Search menu</span>
            <input
              className="h-12 w-full rounded-full border border-border bg-white pr-4 pl-11 text-sm outline-none transition focus:border-[#71836a] focus:ring-3 focus:ring-[#71836a]/15"
              placeholder="Search dishes"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>

        <div className="mt-8 flex gap-2 overflow-x-auto pb-2" aria-label="Menu categories">
          {categoryTabs.map((category) => {
            const isActive = activeCategory === category;

            return (
              <button
                key={category}
                type="button"
                onClick={() => setActiveCategory(category)}
                aria-pressed={isActive}
                className={`shrink-0 rounded-full px-5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-[#263d32] text-white"
                    : "border border-border bg-white text-muted-foreground hover:text-foreground"
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        {visibleItems.length > 0 ? (
          <>
            {/* Mobile: compact horizontal menu rows (thumbnail secondary to info & action) */}
            <div className="mt-5 divide-y divide-border overflow-hidden rounded-2xl border border-[#263d32]/10 bg-white sm:hidden">
              {visibleItems.map((item) => {
                const qty = cart[item.id] ?? 0;

                return (
                  <article
                    key={item.id}
                    className="flex min-h-[104px] items-center gap-3 px-3.5 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      aria-label={`View details for ${item.name}`}
                      className="h-[72px] w-[92px] shrink-0 overflow-hidden rounded-[11px] bg-[#efeee6]"
                    >
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          loading="lazy"
                          className="size-full object-cover"
                        />
                      ) : (
                        <div className="grid size-full place-items-center">
                          <UtensilsCrossed
                            aria-hidden="true"
                            size={20}
                            className="text-[#526557]/60"
                          />
                        </div>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <h3 className="truncate text-[15px] font-semibold text-[#263d32]">
                        {item.name}
                      </h3>
                      {item.description ? (
                        <p className="mt-0.5 line-clamp-2 text-xs leading-4 text-muted-foreground">
                          {item.description}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {item.category_name}
                        </p>
                      )}
                    </button>

                    <div className="flex shrink-0 flex-col items-end justify-between gap-2">
                      <p className="text-sm font-bold text-[#263d32]">
                        {pesoFormatter.format(item.price)}
                      </p>

                      {!item.is_available ? (
                        <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                          Unavailable
                        </span>
                      ) : qty > 0 ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => changeQuantity(item.id, -1)}
                            aria-label={`Remove one ${item.name}`}
                            className="grid size-7 place-items-center rounded-full border border-border bg-white text-[#263d32]"
                          >
                            <Minus aria-hidden="true" size={12} />
                          </button>
                          <span className="w-4 text-center text-xs font-semibold text-[#263d32]">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => changeQuantity(item.id, 1)}
                            aria-label={`Add one ${item.name}`}
                            className="grid size-7 place-items-center rounded-full bg-[#263d32] text-white"
                          >
                            <Plus aria-hidden="true" size={12} />
                          </button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 rounded-full bg-[#263d32] px-3 text-xs text-white hover:bg-[#385746]"
                          onClick={() => changeQuantity(item.id, 1)}
                          aria-label={`Add ${item.name} to order`}
                        >
                          <Plus aria-hidden="true" size={13} />
                          Add
                        </Button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop & tablet: clean responsive grid with interactive modal preview */}
            <div className="mt-6 hidden gap-5 sm:grid sm:grid-cols-2 lg:grid-cols-3">
              {visibleItems.map((item) => {
                const qty = cart[item.id] ?? 0;

                return (
                  <article
                    key={item.id}
                    className="group flex flex-col overflow-hidden rounded-3xl border border-[#263d32]/[0.08] bg-white p-3.5 shadow-[0_10px_35px_-28px_rgba(38,61,50,0.45)] transition-transform hover:-translate-y-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      aria-label={`Preview ${item.name}`}
                      className="relative grid h-36 w-full place-items-center overflow-hidden rounded-2xl bg-[#efeee6] text-left"
                    >
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          loading="lazy"
                          className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <UtensilsCrossed
                          aria-hidden="true"
                          size={32}
                          className="text-[#526557]/60"
                        />
                      )}
                      <span className="absolute right-2.5 bottom-2.5 rounded-full bg-[#263d32]/85 px-2.5 py-0.5 text-[10px] font-medium tracking-wide text-white">
                        {item.category_name}
                      </span>
                    </button>

                    <div className="flex flex-1 flex-col justify-between px-1.5 pt-3.5 pb-1">
                      <button
                        type="button"
                        onClick={() => setSelectedItem(item)}
                        className="text-left"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="font-semibold text-[#263d32] group-hover:underline">
                            {item.name}
                          </h3>
                          <p className="shrink-0 text-sm font-bold text-[#263d32]">
                            {pesoFormatter.format(item.price)}
                          </p>
                        </div>
                        {item.description ? (
                          <p className="mt-1 line-clamp-2 text-sm leading-5 text-muted-foreground">
                            {item.description}
                          </p>
                        ) : null}
                      </button>

                      <div className="mt-4 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedItem(item)}
                          className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-[#263d32] hover:underline"
                        >
                          View details
                        </button>

                        {!item.is_available ? (
                          <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-muted-foreground">
                            Unavailable
                          </span>
                        ) : qty > 0 ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => changeQuantity(item.id, -1)}
                              aria-label={`Remove one ${item.name}`}
                              className="grid size-8 place-items-center rounded-full border border-border hover:bg-secondary"
                            >
                              <Minus aria-hidden="true" size={14} />
                            </button>
                            <span className="w-4 text-center text-sm font-semibold text-[#263d32]">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => changeQuantity(item.id, 1)}
                              aria-label={`Add one ${item.name}`}
                              className="grid size-8 place-items-center rounded-full bg-[#263d32] text-white hover:bg-[#385746]"
                            >
                              <Plus aria-hidden="true" size={14} />
                            </button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            className="h-9 rounded-full bg-[#263d32] px-4 text-white hover:bg-[#385746]"
                            onClick={() => changeQuantity(item.id, 1)}
                            aria-label={`Add ${item.name} to order`}
                          >
                            <Plus aria-hidden="true" />
                            Add
                          </Button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <div className="mt-6 rounded-3xl border border-dashed border-border bg-white/70 px-6 py-14 text-center">
            <Search aria-hidden="true" className="mx-auto text-muted-foreground" />
            <p className="mt-3 font-medium text-[#263d32]">No dishes found</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {items.length === 0
                ? "Menu items added by the restaurant administrator will appear here."
                : "Try another search or category."}
            </p>
          </div>
        )}

        {cartExpanded && (
          <section
            className="mt-8 rounded-3xl border border-[#263d32]/10 bg-white p-5 sm:p-7"
            aria-label="Your order"
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-widest text-[#b46b33] uppercase">
                  Order selection
                </p>
                <h3 className="mt-1 text-xl font-semibold text-[#263d32]">
                  Your order
                </h3>
              </div>
              <button
                type="button"
                className="grid size-9 place-items-center rounded-full hover:bg-secondary"
                onClick={() => setCartExpanded(false)}
                aria-label="Close order summary"
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>

            {cartItems.length > 0 ? (
              <div className="mt-5 divide-y divide-border">
                {cartItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-4 py-4"
                  >
                    <div>
                      <p className="font-medium text-[#263d32]">{item.name}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {pesoFormatter.format(item.price)} each
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          submissionIdRef.current = null;
                          setServeLater((current) => ({
                            ...current,
                            [item.id]: !current[item.id],
                          }));
                        }}
                        className={`mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                          serveLater[item.id]
                            ? "border-[#b46b33]/40 bg-[#b46b33]/10 text-[#8a4d1f]"
                            : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Clock3 aria-hidden="true" size={11} />
                        {serveLater[item.id] ? "Serve later (Dessert)" : "Serve now"}
                      </button>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => changeQuantity(item.id, -1)}
                        className="grid size-8 place-items-center rounded-full border border-border hover:bg-secondary"
                        aria-label={`Remove one ${item.name}`}
                      >
                        <Minus aria-hidden="true" size={14} />
                      </button>
                      <span className="w-4 text-center text-sm font-medium">
                        {cart[item.id]}
                      </span>
                      <button
                        type="button"
                        onClick={() => changeQuantity(item.id, 1)}
                        className="grid size-8 place-items-center rounded-full border border-border hover:bg-secondary"
                        aria-label={`Add one ${item.name}`}
                      >
                        <Plus aria-hidden="true" size={14} />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-4 font-semibold text-[#263d32]">
                  <span>Subtotal</span>
                  <span>{pesoFormatter.format(cartTotal)}</span>
                </div>

                {activeSession ? (
                  <div className="mt-5 space-y-4 border-t border-border pt-5">
                    <label className="block space-y-1.5 text-sm font-medium text-[#263d32]">
                      <span>Order notes (optional)</span>
                      <input
                        type="text"
                        maxLength={300}
                        value={orderNotes}
                        onChange={(event) => setOrderNotes(event.target.value)}
                        placeholder="Allergies, spice level, extra utensils..."
                        className="h-10 w-full rounded-xl border border-input bg-white px-3 text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </label>
                    <Button
                      type="button"
                      disabled={submittingOrder}
                      onClick={openOrderReview}
                      className="h-12 w-full rounded-full bg-[#263d32] text-sm font-semibold text-white hover:bg-[#385746]"
                    >
                      <Send aria-hidden="true" size={16} />
                      Place Order · Table {activeSession.tableNumber}
                    </Button>
                  </div>
                ) : (
                  <div className="mt-5 flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-50/70 p-4 text-sm text-[#263d32]">
                    <QrCode aria-hidden="true" size={18} className="mt-0.5 shrink-0 text-[#b46b33]" />
                    <div>
                      <p className="font-medium">Scan your table QR to place an order</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Ask restaurant staff to assign your table and share the session QR code.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-5 rounded-2xl bg-[#f5f4ee] px-4 py-6 text-center text-sm text-muted-foreground">
                Your cart is empty. Add a dish from the menu above.
              </p>
            )}
          </section>
        )}
      </section>

      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#263d32]/10 bg-[#faf9f5]/95 px-5 py-3 backdrop-blur sm:px-8">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <div>
              <p className="text-xs text-muted-foreground">
                {cartCount} {cartCount === 1 ? "item" : "items"}
              </p>
              <p className="font-semibold text-[#263d32]">
                {pesoFormatter.format(cartTotal)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {activeSession ? (
                <Button
                  type="button"
                  disabled={submittingOrder}
                  onClick={openOrderReview}
                  className="h-11 rounded-full bg-[#b46b33] px-5 text-white hover:bg-[#9c5b2a]"
                >
                  <Send aria-hidden="true" size={15} />
                  Place Order
                </Button>
              ) : null}
              <Button
                type="button"
                className="h-11 rounded-full bg-[#263d32] px-5 text-white hover:bg-[#385746]"
                onClick={() => setCartExpanded((expanded) => !expanded)}
                aria-expanded={cartExpanded}
              >
                <ShoppingBag aria-hidden="true" />
                {cartExpanded ? "Hide order" : "View order"}
                <ArrowRight aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      )}
      {reviewOpen && activeSession ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Review your order"
        >
          <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-border bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
              <div>
                <p className="text-xs font-semibold tracking-widest text-[#b46b33] uppercase">
                  Review your order
                </p>
                <h3 className="mt-0.5 text-lg font-semibold text-[#263d32]">
                  {/^table\s+/i.test(activeSession.tableNumber)
                    ? activeSession.tableNumber
                    : `Table ${activeSession.tableNumber}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                aria-label="Close review"
                className="grid size-8 place-items-center rounded-full hover:bg-secondary"
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <ul className="divide-y divide-border text-sm">
                {cartItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="font-medium text-[#263d32]">
                        <strong>{cart[item.id]}×</strong> {item.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {serveLater[item.id] ? "Serve later (Dessert)" : "Serve now"}
                      </p>
                    </div>
                    <span className="font-semibold text-[#263d32]">
                      {pesoFormatter.format(item.price * (cart[item.id] ?? 0))}
                    </span>
                  </li>
                ))}
              </ul>

              <label className="block space-y-1.5 text-sm font-medium text-[#263d32]">
                <span>Order notes (optional)</span>
                <input
                  type="text"
                  maxLength={300}
                  value={orderNotes}
                  onChange={(event) => setOrderNotes(event.target.value)}
                  placeholder="Allergies, spice level, extra utensils..."
                  className="h-10 w-full rounded-xl border border-input bg-white px-3 text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>

              <div className="flex items-center justify-between rounded-2xl bg-[#f5f4ee] px-4 py-3 font-semibold text-[#263d32]">
                <span>Order subtotal</span>
                <span className="text-lg">{pesoFormatter.format(cartTotal)}</span>
              </div>
            </div>

            <div className="space-y-2.5 border-t border-border px-6 py-4">
              <Button
                type="button"
                disabled={submittingOrder}
                onClick={placeOrder}
                className="h-11 w-full rounded-full bg-[#263d32] text-sm font-semibold text-white hover:bg-[#385746]"
              >
                <Send aria-hidden="true" size={15} />
                {submittingOrder ? "Sending order..." : "Continue & Send Order"}
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={submittingOrder}
                  onClick={() => setReviewOpen(false)}
                  className="h-10 rounded-full border border-border text-xs font-semibold text-[#263d32] hover:bg-secondary"
                >
                  Add more food
                </button>
                <button
                  type="button"
                  disabled={submittingOrder}
                  onClick={cancelCartOrder}
                  className="h-10 rounded-full border border-destructive/30 text-xs font-semibold text-destructive hover:bg-destructive/5"
                >
                  Cancel order
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <MenuItemModal
        item={selectedItem}
        quantity={selectedItem ? (cart[selectedItem.id] ?? 0) : 0}
        serveLater={selectedItem ? Boolean(serveLater[selectedItem.id]) : false}
        hasActiveSession={Boolean(activeSession)}
        onClose={() => setSelectedItem(null)}
        onChangeQuantity={changeQuantity}
        onToggleServeLater={(itemId) => {
          submissionIdRef.current = null;
          setServeLater((current) => ({
            ...current,
            [itemId]: !current[itemId],
          }));
        }}
      />

      <SiteFooter
        restaurantName={settings.restaurant_name}
        className={cartCount > 0 ? "pb-28" : undefined}
      />
    </main>
  );
}
