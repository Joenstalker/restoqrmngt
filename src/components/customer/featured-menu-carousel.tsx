"use client";

import { useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import type { MenuItem } from "@/lib/menu/types";

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function FeaturedMenuCarousel({
  items,
  onSelectItem,
}: {
  items: MenuItem[];
  onSelectItem: (item: MenuItem) => void;
}) {
  const [isPaused, setIsPaused] = useState(false);
  const desktopTrackRef = useRef<HTMLDivElement>(null);
  const mobileTrackRef = useRef<HTMLDivElement>(null);

  const featuredItems = (() => {
    const withPhotos = items.filter((item) => Boolean(item.image_url));
    const withoutPhotos = items.filter((item) => !item.image_url);
    return [...withPhotos, ...withoutPhotos].slice(0, 12);
  })();

  if (featuredItems.length === 0) {
    return null;
  }

  const shouldLoop = featuredItems.length >= 2;
  const marqueeDuration = `${Math.max(24, featuredItems.length * 6)}s`;

  function scrollByCard(direction: -1 | 1) {
    if (mobileTrackRef.current && mobileTrackRef.current.offsetParent !== null) {
      mobileTrackRef.current.scrollBy({
        left: direction * 260,
        behavior: "smooth",
      });
      return;
    }

    if (desktopTrackRef.current) {
      setIsPaused(true);
      desktopTrackRef.current.scrollBy({
        left: direction * 300,
        behavior: "smooth",
      });
    }
  }

  return (
    <section
      id="featured"
      aria-label="Featured dishes showcase"
      className="mx-auto w-full max-w-7xl px-5 py-10 sm:px-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.18em] text-[#b46b33] uppercase">
            <Sparkles aria-hidden="true" size={13} />
            Featured menu
          </p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#263d32] sm:text-3xl">
            Fresh from our kitchen
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {shouldLoop ? (
            <button
              type="button"
              onClick={() => setIsPaused((paused) => !paused)}
              aria-label={
                isPaused ? "Resume menu showcase" : "Pause menu showcase"
              }
              className="hidden h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-xs font-medium text-[#263d32] transition-colors hover:bg-secondary sm:inline-flex"
            >
              {isPaused ? (
                <>
                  <Play aria-hidden="true" size={13} />
                  Play
                </>
              ) : (
                <>
                  <Pause aria-hidden="true" size={13} />
                  Pause
                </>
              )}
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => scrollByCard(-1)}
            aria-label="Previous featured dish"
            className="grid size-11 place-items-center rounded-full border border-[#EAE6DF] bg-white text-[#1C1917] transition-colors hover:bg-[#FAF9F6]"
          >
            <ChevronLeft aria-hidden="true" size={16} />
          </button>
          <button
            type="button"
            onClick={() => scrollByCard(1)}
            aria-label="Next featured dish"
            className="grid size-11 place-items-center rounded-full border border-[#EAE6DF] bg-white text-[#1C1917] transition-colors hover:bg-[#FAF9F6]"
          >
            <ChevronRight aria-hidden="true" size={16} />
          </button>

          <a
            href="#menu"
            className="ml-1 hidden text-xs font-semibold text-[#263d32] underline-offset-4 hover:underline sm:inline-block"
          >
            View all menu
          </a>
        </div>
      </div>

      {/* Mobile: touch-friendly horizontal swipeable compact cards */}
      <div
        ref={mobileTrackRef}
        className="mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:hidden"
      >
        {featuredItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectItem(item)}
            className="flex w-[264px] shrink-0 snap-start items-center gap-3 rounded-2xl border border-[#263d32]/10 bg-white p-2.5 text-left shadow-xs transition-colors active:bg-secondary/50"
          >
            <div className="aspect-square w-[76px] shrink-0 overflow-hidden rounded-xl bg-[#FAF9F6]">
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
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[#263d32]">
                {item.name}
              </p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {item.category_name}
              </p>
              <p className="mt-1.5 text-sm font-bold text-[#b46b33]">
                {pesoFormatter.format(item.price)}
              </p>
            </div>
          </button>
        ))}
      </div>

      {/* Desktop: continuous smooth marquee loop (pauses on hover/focus or manual control) */}
      <div
        ref={desktopTrackRef}
        className={`group relative mt-5 hidden overflow-hidden sm:block ${
          isPaused ? "overflow-x-auto pb-2" : ""
        }`}
      >
        <div
          style={
            {
              "--marquee-duration": marqueeDuration,
            } as React.CSSProperties
          }
          className={`flex w-max gap-4 ${
            shouldLoop && !isPaused
              ? "animate-menu-marquee group-hover:animate-menu-marquee-paused group-focus-within:animate-menu-marquee-paused"
              : ""
          }`}
        >
          {(shouldLoop && !isPaused
            ? [...featuredItems, ...featuredItems]
            : featuredItems
          ).map((item, idx) => (
            <button
              key={`${item.id}-${idx}`}
              type="button"
              onClick={() => onSelectItem(item)}
              className="flex w-[290px] shrink-0 items-center gap-3.5 rounded-2xl border border-[#263d32]/10 bg-white p-3 text-left shadow-[0_8px_24px_-18px_rgba(38,61,50,0.45)] transition-transform hover:-translate-y-0.5 hover:border-[#263d32]/25"
            >
              <div className="aspect-square w-[80px] shrink-0 overflow-hidden rounded-xl bg-[#FAF9F6]">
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
                      size={22}
                      className="text-[#526557]/60"
                    />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <span className="block truncate text-[10px] font-semibold tracking-wider text-[#b46b33] uppercase">
                  {item.category_name}
                </span>
                <p className="mt-0.5 truncate text-sm font-semibold text-[#263d32]">
                  {item.name}
                </p>
                {item.description ? (
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {item.description}
                  </p>
                ) : null}
                <p className="mt-1.5 text-sm font-bold text-[#263d32]">
                  {pesoFormatter.format(item.price)}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
