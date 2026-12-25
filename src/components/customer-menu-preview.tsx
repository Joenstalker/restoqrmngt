"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import {
  ArrowDown,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  Clock3,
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
import { DiningStepper } from "@/components/customer/dining-stepper";
import { FeaturedMenuCarousel } from "@/components/customer/featured-menu-carousel";
import { LiveFloorPlan } from "@/components/customer/live-floor-plan";
import { MenuItemModal } from "@/components/customer/menu-item-modal";
import { QrScannerModal } from "@/components/customer/qr-scanner-modal";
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

const CART_STORAGE_KEY = "restoqrmngt_guest_cart_v1";

function formatTableLabel(tableNumber: string): string {
  const trimmed = tableNumber.trim();
  return /^table\s+/i.test(trimmed) ? trimmed : `Table ${trimmed}`;
}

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
  const [qrOpen, setQrOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [openStatus, setOpenStatus] = useState<RestaurantOpenStatus | null>(null);
  const [loginMenuOpen, setLoginMenuOpen] = useState(false);
  const [cartHydrated, setCartHydrated] = useState(false);
  const loginMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      try {
        const raw = window.localStorage.getItem(CART_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            cart?: Record<string, number>;
            serveLater?: Record<string, boolean>;
            orderNotes?: string;
          };
          if (parsed.cart && typeof parsed.cart === "object") {
            setCart(parsed.cart);
          }
          if (parsed.serveLater && typeof parsed.serveLater === "object") {
            setServeLater(parsed.serveLater);
          }
          if (typeof parsed.orderNotes === "string") {
            setOrderNotes(parsed.orderNotes);
          }
        }
      } catch {
        // Ignore storage access or malformed JSON errors
      } finally {
        setCartHydrated(true);
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    if (!cartHydrated) {
      return;
    }
    try {
      if (Object.keys(cart).length === 0 && !orderNotes) {
        window.localStorage.removeItem(CART_STORAGE_KEY);
      } else {
        window.localStorage.setItem(
          CART_STORAGE_KEY,
          JSON.stringify({ cart, serveLater, orderNotes }),
        );
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [cart, serveLater, orderNotes, cartHydrated]);

  useEffect(() => {
    if (!reviewOpen && !cartExpanded) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setReviewOpen(false);
        setCartExpanded(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [reviewOpen, cartExpanded]);

  useEffect(() => {
    const supabase = createClient();
    let refreshTimer: number | null = null;
    const scheduleRefresh = () => {
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer);
      }
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        router.refresh();
      }, 450);
    };
    const channel = supabase
      .channel("public-menu-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "menu_items" },
        scheduleRefresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "categories" },
        scheduleRefresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "restaurant_tables" },
        scheduleRefresh,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "restaurant_settings" },
        scheduleRefresh,
      )
      .subscribe();

    return () => {
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer);
      }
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

  const categoryTabs = useMemo(() => {
    const activeNames = new Set(items.map((item) => item.category_name));
    return [
      "All",
      ...categories
        .map((category) => category.name)
        .filter((name) => activeNames.has(name)),
    ];
  }, [categories, items]);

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
      text: `Your order for ${formatTableLabel(activeSession.tableNumber)} is awaiting reception confirmation.`,
      confirmButtonText: "Track order & receipt",
    });
    router.push("/table");
    router.refresh();
  }

  return (
    <main className="font-bento flex min-h-dvh flex-col overflow-x-clip bg-[#FAF9F6] text-[#1C1917]">
      {settings.announcement_text ? (
        <div className="border-b border-[#D97706]/20 bg-[#FEF3C7]/70 px-4 py-2 text-center text-xs font-medium text-[#92400E]">
          {settings.announcement_text}
        </div>
      ) : null}
      {activeSession ? (
        <div className="border-b border-[#16A34A]/20 bg-[#1C1917] px-4 py-2 text-center text-xs font-medium text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 aria-hidden="true" size={14} className="text-[#4ADE80]" />
              Dining at <strong>{formatTableLabel(activeSession.tableNumber)}</strong>
            </span>
            <Link
              href="/table"
              className="underline underline-offset-4 hover:text-[#FDE68A]"
            >
              Track my orders
            </Link>
          </div>
        </div>
      ) : null}

      <header className="sticky top-0 z-30 border-b border-[#EAE6DF] bg-[#FAF9F6]/85 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3" aria-label={settings.restaurant_name}>
            <span
              className={`grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl sm:size-12 ${
                settings.logo_url
                  ? "border border-[#EAE6DF] bg-white p-1 shadow-xs"
                  : "bg-[#1C1917] text-white"
              }`}
            >
              {settings.logo_url ? (
                <img
                  src={settings.logo_url}
                  alt={settings.restaurant_name}
                  className="size-full object-contain"
                />
              ) : (
                <UtensilsCrossed aria-hidden="true" size={19} />
              )}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-base font-bold tracking-[-0.02em] text-[#1C1917] sm:text-lg">
                {settings.restaurant_name}
              </span>
              <span className="block text-[11px] font-medium text-[#57534E]">
                Digital menu
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#57534E] md:flex">
            <a className="transition-colors hover:text-[#1C1917]" href="#menu">
              Menu
            </a>
            <a className="transition-colors hover:text-[#1C1917]" href="#tables">
              Tables
            </a>
            {settings.customer_guide_enabled &&
            settings.customer_guide_steps.length > 0 ? (
              <a className="transition-colors hover:text-[#1C1917]" href="#guide">
                How it Works
              </a>
            ) : null}
            <a className="transition-colors hover:text-[#1C1917]" href="#about">
              About
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <div className="relative" ref={loginMenuRef}>
              <button
                type="button"
                onClick={() => setLoginMenuOpen((open) => !open)}
                aria-expanded={loginMenuOpen}
                aria-haspopup="menu"
                aria-label="Staff and admin login"
                className="tactile-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-white px-3 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#FAF9F6] sm:px-4 sm:text-sm"
              >
                <LogIn aria-hidden="true" size={15} />
                <span className="hidden sm:inline">Login</span>
                <ChevronDown
                  aria-hidden="true"
                  size={13}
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

          <button
            type="button"
            onClick={() => setCartExpanded(true)}
            className="tactile-press inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-[#EAE6DF] bg-white px-3 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#FAF9F6] sm:px-4 sm:text-sm"
            aria-label={`Open your order, ${cartCount} items in cart`}
          >
            <ShoppingBag aria-hidden="true" size={15} className="shrink-0 text-[#D97706]" />
            <span className="hidden sm:inline">Your order</span>
            <span className="sm:hidden">Order</span>
            <span
              key={cartCount}
              className="animate-badge-pop grid min-w-5 place-items-center rounded-full bg-[#1C1917] px-1.5 py-0.5 text-[11px] font-bold text-white"
            >
              {cartCount}
            </span>
          </button>
        </div>
        </div>
      </header>

      {/* Asymmetric Bento Hero Grid */}
      <section className="mx-auto grid w-full max-w-7xl gap-5 px-4 pt-6 pb-6 sm:px-6 lg:grid-cols-[1.12fr_0.88fr] lg:items-start lg:px-8 lg:pt-8">
        {/* Left Bento Card: Main Hero */}
        <div
          id="about"
          className="scroll-mt-24 flex flex-col justify-between rounded-3xl border border-[#EAE6DF] bg-white p-6 shadow-[0_8px_30px_-24px_rgba(28,25,23,0.22)] sm:p-8"
        >
          <div>
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setHoursOpen((open) => !open)}
                aria-expanded={hoursOpen}
                className="tactile-press inline-flex items-center gap-2 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3.5 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#D97706]/40"
              >
                <span className="relative flex size-2">
                  {openStatus?.isOpen ? (
                    <span
                      aria-hidden="true"
                      className="animate-bento-pulse-ring absolute inline-flex size-full rounded-full bg-[#16A34A]"
                    />
                  ) : null}
                  <span
                    className={`relative inline-flex size-2 rounded-full ${
                      openStatus
                        ? openStatus.isOpen
                          ? "bg-[#16A34A]"
                          : "bg-[#D97706]"
                        : "bg-[#16A34A]"
                    }`}
                  />
                </span>
                {openStatus ? (
                  <>
                    <span className="font-semibold">{openStatus.statusLabel}</span>
                    <span className="text-[#57534E]">
                      · {openStatus.detailLabel}
                    </span>
                  </>
                ) : (
                  <span>{settings.operating_hours}</span>
                )}
                <ChevronDown
                  aria-hidden="true"
                  size={13}
                  className={`text-[#57534E] transition-transform ${
                    hoursOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {openStatus ? (
                <span className="text-xs text-[#57534E]">
                  {settings.operating_hours}
                </span>
              ) : null}
            </div>

            {hoursOpen ? (
              <div className="mb-6 max-w-md rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-4">
                <p className="text-[11px] font-semibold tracking-wider text-[#D97706] uppercase">
                  Opening days &amp; hours
                </p>
                <ul className="mt-2 divide-y divide-[#EAE6DF] text-xs">
                  {DAY_ORDER.map((day) => {
                    const entry = settings.weekly_schedule[day];
                    const isToday = openStatus?.todayKey === day;
                    return (
                      <li
                        key={day}
                        className={`flex items-center justify-between py-1.5 ${
                          isToday ? "font-semibold text-[#1C1917]" : "text-[#57534E]"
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

            <h1 className="max-w-xl text-4xl leading-[1.06] font-extrabold tracking-[-0.02em] text-[#1C1917] sm:text-5xl lg:text-[3.35rem]">
              {settings.tagline}
            </h1>
            <p className="mt-4 max-w-lg text-sm leading-6 text-[#57534E] sm:text-base sm:leading-7">
              {settings.hero_description}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                className="tactile-press inline-flex h-11 items-center gap-2 rounded-full bg-[#1C1917] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#292524]"
                href="#menu"
              >
                Explore Menu
                <ArrowDown aria-hidden="true" size={16} />
              </a>
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="tactile-press inline-flex h-11 items-center gap-2 rounded-full border border-[#EAE6DF] bg-white px-5 text-sm font-semibold text-[#1C1917] transition-colors hover:bg-[#FAF9F6]"
              >
                <Camera aria-hidden="true" size={16} className="text-[#D97706]" />
                Scan Table QR
              </button>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-[#EAE6DF] pt-5 text-xs text-[#57534E]">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3 py-1.5 font-medium text-[#1C1917] transition-colors hover:border-[#D97706]/50"
            >
              <MapPin aria-hidden="true" size={13} className="text-[#D97706]" />
              {settings.address}
            </a>
            {settings.contact_phone ? (
              <a
                href={`tel:${settings.contact_phone}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3 py-1.5 transition-colors hover:text-[#1C1917]"
              >
                <Phone aria-hidden="true" size={13} className="text-[#D97706]" />
                {settings.contact_phone}
              </a>
            ) : null}
            {settings.contact_email ? (
              <a
                href={`mailto:${settings.contact_email}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3 py-1.5 transition-colors hover:text-[#1C1917]"
              >
                <Mail aria-hidden="true" size={13} className="text-[#D97706]" />
                {settings.contact_email}
              </a>
            ) : null}
          </div>
        </div>

        {/* Right Bento Card: Interactive Live Floor Plan */}
        <LiveFloorPlan tables={availableTables} />
      </section>

      <FeaturedMenuCarousel items={items} onSelectItem={setSelectedItem} />

      {settings.customer_guide_enabled &&
      settings.customer_guide_steps.length > 0 ? (
        <DiningStepper steps={settings.customer_guide_steps} />
      ) : null}

      <section
        id="menu"
        className="scroll-mt-24 mx-auto w-full max-w-7xl flex-1 px-5 pb-20 pt-10 sm:px-8 sm:pt-14"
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

        <div
          className="no-scrollbar mt-8 flex gap-2 overflow-x-auto pb-2"
          aria-label="Menu categories"
        >
          {categoryTabs.map((category) => {
            const isActive = activeCategory === category;

            return (
              <button
                key={category}
                type="button"
                onClick={() => setActiveCategory(category)}
                aria-pressed={isActive}
                className={`tactile-press shrink-0 rounded-full px-5 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? "bg-[#D97706] text-white shadow-xs"
                    : "border border-[#EAE6DF] bg-white text-[#57534E] hover:border-[#D97706]/40 hover:text-[#1C1917]"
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
                      className="aspect-square w-[76px] shrink-0 overflow-hidden rounded-xl bg-[#FAF9F6]"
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
                      <h3 className="line-clamp-2 text-[15px] leading-snug font-semibold text-[#1C1917]">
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
                    className="bento-card-lift group flex flex-col overflow-hidden rounded-3xl border border-[#EAE6DF] bg-white p-3.5 shadow-[0_8px_28px_-22px_rgba(28,25,23,0.28)]"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      aria-label={`Preview ${item.name}`}
                      className="relative grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-2xl bg-[#FAF9F6] text-left"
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

                      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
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
          <div className="mt-6 rounded-3xl border border-[#EAE6DF] bg-white px-6 py-12 text-center shadow-[0_8px_30px_-24px_rgba(28,25,23,0.18)]">
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#FAF9F6] text-[#D97706]">
              <UtensilsCrossed aria-hidden="true" size={22} />
            </div>
            <p className="mt-3 text-base font-semibold text-[#1C1917]">
              {items.length === 0
                ? "Kitchen is prepping today's fresh menu"
                : "No matching dishes found"}
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[#57534E]">
              {items.length === 0
                ? "Check back shortly or ask our staff for today's daily specials."
                : "Try another search term or switch to a different category above."}
            </p>
          </div>
        )}

        {cartExpanded && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-xs sm:items-stretch sm:justify-end"
            role="dialog"
            aria-modal="true"
            aria-label="Your order"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setCartExpanded(false);
              }
            }}
          >
            <section className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#EAE6DF] bg-white shadow-2xl sm:max-h-dvh sm:max-w-md sm:rounded-none sm:rounded-l-3xl">
              <div className="flex items-center justify-between gap-4 border-b border-[#EAE6DF] px-5 py-4 sm:px-6">
                <div>
                  <p className="text-[11px] font-semibold tracking-widest text-[#D97706] uppercase">
                    Order selection
                  </p>
                  <h3 className="mt-0.5 text-xl font-semibold text-[#1C1917]">
                    Your order
                  </h3>
                </div>
                <button
                  type="button"
                  className="grid size-10 place-items-center rounded-full text-[#57534E] hover:bg-[#FAF9F6]"
                  onClick={() => setCartExpanded(false)}
                  aria-label="Close order summary"
                >
                  <X aria-hidden="true" size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6">
                {cartItems.length > 0 ? (
                  <div className="divide-y divide-[#EAE6DF]">
                    {cartItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-4 py-4"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[#1C1917]">{item.name}</p>
                          <p className="mt-0.5 text-sm text-[#57534E]">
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
                                ? "border-[#D97706]/40 bg-[#D97706]/10 text-[#B45309]"
                                : "border-[#EAE6DF] bg-[#FAF9F6] text-[#57534E] hover:text-[#1C1917]"
                            }`}
                          >
                            <Clock3 aria-hidden="true" size={11} />
                            {serveLater[item.id] ? "Serve later" : "Serve now"}
                          </button>
                        </div>
                        <div className="flex shrink-0 items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => changeQuantity(item.id, -1)}
                            className="grid size-9 place-items-center rounded-full border border-[#EAE6DF] hover:bg-[#FAF9F6]"
                            aria-label={`Remove one ${item.name}`}
                          >
                            <Minus aria-hidden="true" size={14} />
                          </button>
                          <span className="w-5 text-center text-sm font-semibold text-[#1C1917]">
                            {cart[item.id]}
                          </span>
                          <button
                            type="button"
                            onClick={() => changeQuantity(item.id, 1)}
                            className="grid size-9 place-items-center rounded-full border border-[#EAE6DF] hover:bg-[#FAF9F6]"
                            aria-label={`Add one ${item.name}`}
                          >
                            <Plus aria-hidden="true" size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-2xl bg-[#FAF9F6] px-4 py-10 text-center text-sm text-[#57534E]">
                    Your cart is empty. Add a dish from the menu to get started.
                  </p>
                )}
              </div>

              {cartItems.length > 0 ? (
                <div className="space-y-4 border-t border-[#EAE6DF] bg-[#FAF9F6]/70 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
                  <div className="flex items-center justify-between text-base font-bold text-[#1C1917]">
                    <span>Subtotal</span>
                    <span>{pesoFormatter.format(cartTotal)}</span>
                  </div>

                  {activeSession ? (
                    <div className="space-y-3">
                      <label className="block space-y-1.5 text-xs font-semibold text-[#1C1917]">
                        <span>Order notes (optional)</span>
                        <input
                          type="text"
                          maxLength={300}
                          value={orderNotes}
                          onChange={(event) => setOrderNotes(event.target.value)}
                          placeholder="Allergies, spice level, extra utensils..."
                          className="h-10 w-full rounded-xl border border-[#EAE6DF] bg-white px-3 text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-[#D97706]/40"
                        />
                      </label>
                      <Button
                        type="button"
                        disabled={submittingOrder}
                        onClick={() => {
                          setCartExpanded(false);
                          openOrderReview();
                        }}
                        className="h-11 w-full rounded-full bg-[#1C1917] text-sm font-semibold text-white hover:bg-[#292524]"
                      >
                        <Send aria-hidden="true" size={16} />
                        Place Order · {formatTableLabel(activeSession.tableNumber)}
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-start gap-3 rounded-2xl border border-[#D97706]/30 bg-[#FEF3C7]/60 p-3.5 text-xs text-[#1C1917]">
                      <QrCode aria-hidden="true" size={18} className="mt-0.5 shrink-0 text-[#D97706]" />
                      <div>
                        <p className="font-semibold">Scan your table QR to place an order</p>
                        <p className="mt-0.5 text-[#57534E]">
                          Ask restaurant staff to assign your table and scan the table QR code.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </section>
          </div>
        )}
      </section>

      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#263d32]/10 bg-[#faf9f5]/95 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-8">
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
          onClick={(event) => {
            if (event.target === event.currentTarget && !submittingOrder) {
              setReviewOpen(false);
            }
          }}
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
                        {serveLater[item.id] ? "Serve later" : "Serve now"}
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

      {/* Mobile Floating Action Button (FAB) for one-tap QR scanning */}
      {!cartExpanded && !reviewOpen && cartCount === 0 ? (
        <button
          type="button"
          onClick={() => setQrOpen(true)}
          aria-label="Scan Table QR"
          className="tactile-press fixed right-4 bottom-5 z-30 inline-flex h-11 items-center gap-2 rounded-full bg-[#1C1917] px-4 text-xs font-semibold text-white shadow-[0_12px_28px_-8px_rgba(28,25,23,0.55)] sm:hidden"
        >
          <Camera aria-hidden="true" size={15} className="text-[#F59E0B]" />
          Scan Table QR
        </button>
      ) : null}

      <QrScannerModal open={qrOpen} onClose={() => setQrOpen(false)} />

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
