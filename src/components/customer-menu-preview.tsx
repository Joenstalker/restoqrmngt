"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ChefHat,
  ChevronDown,
  Clock3,
  ConciergeBell,
  LogIn,
  MapPin,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { demoMenuItems, menuCategories } from "@/lib/demo-menu";

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export default function CustomerMenuPreview() {
  const [activeCategory, setActiveCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartExpanded, setCartExpanded] = useState(false);
  const [loginMenuOpen, setLoginMenuOpen] = useState(false);
  const loginMenuRef = useRef<HTMLDivElement>(null);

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

  const visibleItems = useMemo(() => {
    const query = search.trim().toLowerCase();

    return demoMenuItems.filter((item) => {
      const matchesCategory =
        activeCategory === "All" || item.category === activeCategory;
      const matchesSearch =
        query.length === 0 ||
        `${item.name} ${item.description}`.toLowerCase().includes(query);

      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, search]);

  const cartItems = demoMenuItems.filter((item) => (cart[item.id] ?? 0) > 0);
  const cartCount = Object.values(cart).reduce((total, quantity) => total + quantity, 0);
  const cartTotal = cartItems.reduce(
    (total, item) => total + item.price * (cart[item.id] ?? 0),
    0,
  );

  function changeQuantity(itemId: string, change: number) {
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

  return (
    <main className="min-h-screen overflow-hidden">
      <div className="border-b border-amber-900/10 bg-[#263d32] px-4 py-2 text-center text-xs font-medium tracking-wide text-white/90">
        FRONTEND PREVIEW · Menu items and prices shown are sample content
      </div>

      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <a href="#" className="flex items-center gap-3" aria-label="Restaurant home">
          <span className="grid size-10 place-items-center rounded-full bg-[#263d32] text-white">
            <UtensilsCrossed aria-hidden="true" size={18} />
          </span>
          <span>
            <span className="block font-semibold tracking-tight">Restaurant</span>
            <span className="block text-xs text-muted-foreground">Digital menu</span>
          </span>
        </a>

        <nav className="hidden items-center gap-8 text-sm text-muted-foreground sm:flex">
          <a className="transition-colors hover:text-foreground" href="#menu">
            Menu
          </a>
          <a className="transition-colors hover:text-foreground" href="#tables">
            Table availability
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
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#263d32]/10 bg-white/70 px-3 py-1.5 text-xs font-medium text-[#263d32]">
            <span className="size-2 rounded-full bg-[#d78a42]" />
            A first look at your digital dining experience
          </div>
          <h1 className="max-w-2xl text-5xl leading-[1.05] font-semibold tracking-[-0.055em] text-[#263d32] sm:text-6xl lg:text-7xl">
            Good food,
            <br />
            one tap away.
          </h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-muted-foreground sm:text-lg">
            Explore the sample menu below. Staff-confirmed table access and live
            restaurant details will be connected in a later phase.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5">
              <MapPin aria-hidden="true" size={16} className="text-[#b46b33]" />
              Malaybalay City, Bukidnon
            </span>
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5">
              <Clock3 aria-hidden="true" size={16} className="text-[#b46b33]" />
              Dine-in ordering
            </span>
          </div>
          <a
            className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-[#263d32] transition-colors hover:text-[#b46b33]"
            href="#menu"
          >
            Browse sample menu
            <ArrowDown aria-hidden="true" size={16} />
          </a>
        </div>

        <div className="relative mx-auto w-full max-w-md">
          <div className="absolute -right-4 -top-5 size-24 rounded-full bg-[#e6b77c]/40 blur-2xl" />
          <div className="absolute -bottom-5 -left-4 size-28 rounded-full bg-[#a7b49b]/50 blur-2xl" />
          <div className="relative overflow-hidden rounded-[2rem] bg-[#e9e5d8] p-5 shadow-[0_24px_70px_-35px_rgba(38,61,50,0.5)] sm:p-7">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-[0.16em] text-[#526557] uppercase">
                Made for sharing
              </span>
              <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-medium text-[#526557]">
                Preview
              </span>
            </div>
            <div className="relative mt-5 grid aspect-[1.1] place-items-center overflow-hidden rounded-[1.5rem] bg-[radial-gradient(ellipse_at_50%_45%,#fff5dc_0%,#d8c28e_48%,#71836a_100%)]">
              <div className="absolute size-[68%] rounded-full border-[14px] border-[#f9f4e8] bg-[#f7e9c9] shadow-[0_18px_35px_-20px_rgba(24,37,29,0.7)] sm:border-[18px]" />
              <div className="absolute left-[27%] top-[28%] size-10 rounded-full bg-[#bb6540] shadow-[22px_18px_0_2px_#d18a45,45px_-5px_0_0_#819058,-6px_42px_0_1px_#d18a45,29px_47px_0_0_#b8663f]" />
              <div className="absolute right-[19%] bottom-[21%] size-8 rounded-full bg-[#718c54] opacity-90" />
              <span className="absolute bottom-4 rounded-full bg-white/80 px-3 py-1 text-[10px] font-semibold tracking-widest text-[#263d32] uppercase">
                Sample artwork
              </span>
            </div>
            <div className="flex items-end justify-between gap-4 pt-5">
              <div>
                <p className="font-serif text-2xl text-[#263d32]">A seat at the table</p>
                <p className="mt-1 text-sm text-[#667366]">
                  Browse, choose, and enjoy.
                </p>
              </div>
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#263d32] text-white">
                <ArrowRight aria-hidden="true" size={18} />
              </span>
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
              Available table numbers will appear here when live data is connected.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#657468]">
            <span className="size-2 rounded-full bg-[#d78a42]" />
            Preview only
          </span>
        </div>
      </section>

      <section
        id="menu"
        className="mx-auto w-full max-w-7xl px-5 pb-32 pt-14 sm:px-8 sm:pt-20"
      >
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-[#b46b33] uppercase">
              From the kitchen
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#263d32] sm:text-4xl">
              The sample menu
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
              Sample dishes and prices are for preview only and are not the
              restaurant&apos;s confirmed menu.
            </p>
          </div>
          <label className="relative block w-full md:max-w-xs">
            <Search
              aria-hidden="true"
              size={17}
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground"
            />
            <span className="sr-only">Search sample menu</span>
            <input
              className="h-12 w-full rounded-full border border-border bg-white pr-4 pl-11 text-sm outline-none transition focus:border-[#71836a] focus:ring-3 focus:ring-[#71836a]/15"
              placeholder="Search the sample menu"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>

        <div className="mt-8 flex gap-2 overflow-x-auto pb-2" aria-label="Menu categories">
          {menuCategories.map((category) => {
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
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleItems.map((item) => (
              <article
                key={item.id}
                className="group overflow-hidden rounded-3xl border border-[#263d32]/[0.07] bg-white p-3 shadow-[0_10px_35px_-28px_rgba(38,61,50,0.45)] transition-transform hover:-translate-y-1"
              >
                <div
                  aria-hidden="true"
                  className={`relative grid h-48 place-items-center overflow-hidden rounded-[1.3rem] ${item.artClass}`}
                >
                  <span className="absolute top-3 left-3 rounded-full bg-white/85 px-3 py-1 text-[10px] font-semibold tracking-wider text-[#526557] uppercase">
                    Sample
                  </span>
                  <span className="text-7xl drop-shadow-md transition-transform group-hover:scale-105">
                    {item.illustration}
                  </span>
                  <span className="absolute right-3 bottom-3 rounded-full bg-[#263d32]/85 px-3 py-1 text-[10px] font-medium tracking-wide text-white">
                    {item.category}
                  </span>
                </div>
                <div className="px-2 pt-4 pb-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-[#263d32]">{item.name}</h3>
                      <p className="mt-1 text-sm leading-5 text-muted-foreground">
                        {item.description}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold text-[#263d32]">
                      {pesoFormatter.format(item.price)}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-xs text-[#778176]">Preview price</span>
                    <Button
                      type="button"
                      size="sm"
                      className="h-9 rounded-full bg-[#263d32] px-4 text-white hover:bg-[#385746]"
                      onClick={() => changeQuantity(item.id, 1)}
                      aria-label={`Add ${item.name} to preview cart`}
                    >
                      <Plus aria-hidden="true" />
                      Add
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-3xl border border-dashed border-border bg-white/70 px-6 py-14 text-center">
            <Search aria-hidden="true" className="mx-auto text-muted-foreground" />
            <p className="mt-3 font-medium text-[#263d32]">No sample dishes found</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try another search or category.
            </p>
          </div>
        )}

        {cartExpanded && (
          <section
            className="mt-8 rounded-3xl border border-[#263d32]/10 bg-white p-5 sm:p-7"
            aria-label="Preview cart"
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-widest text-[#b46b33] uppercase">
                  Local preview only
                </p>
                <h3 className="mt-1 text-xl font-semibold text-[#263d32]">
                  Your order
                </h3>
              </div>
              <button
                type="button"
                className="grid size-9 place-items-center rounded-full hover:bg-secondary"
                onClick={() => setCartExpanded(false)}
                aria-label="Close preview cart"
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
                  <span>Preview subtotal</span>
                  <span>{pesoFormatter.format(cartTotal)}</span>
                </div>
              </div>
            ) : (
              <p className="mt-5 rounded-2xl bg-[#f5f4ee] px-4 py-6 text-center text-sm text-muted-foreground">
                Your preview cart is empty. Add a sample dish to try it out.
              </p>
            )}
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              This sample cart is stored only in this page&apos;s temporary state.
              It does not submit an order or contact a server.
            </p>
          </section>
        )}
      </section>

      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#263d32]/10 bg-[#faf9f5]/95 px-5 py-3 backdrop-blur sm:px-8">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <div>
              <p className="text-xs text-muted-foreground">
                {cartCount} sample {cartCount === 1 ? "item" : "items"}
              </p>
              <p className="font-semibold text-[#263d32]">
                {pesoFormatter.format(cartTotal)}
              </p>
            </div>
            <Button
              type="button"
              className="h-11 rounded-full bg-[#263d32] px-5 text-white hover:bg-[#385746]"
              onClick={() => setCartExpanded((expanded) => !expanded)}
              aria-expanded={cartExpanded}
            >
              <ShoppingBag aria-hidden="true" />
              {cartExpanded ? "Hide preview cart" : "View preview cart"}
              <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </main>
  );
}
