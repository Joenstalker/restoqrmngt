"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const MAX_OVERLAY_DURATION_MS = 1000;
const DOTS = Array.from({ length: 8 }, (_, index) => index);

function RoundDotSpinner() {
  return (
    <div
      className="relative size-12"
      aria-hidden="true"
    >
      {DOTS.map((index) => {
        const angle = index * 45;
        return (
          <span
            key={index}
            className="absolute inset-0 flex justify-center"
            style={{ transform: `rotate(${angle}deg)` }}
          >
            <span
              className="animate-dot-spinner size-2.5 rounded-full"
              style={{
                backgroundColor: index % 2 === 0 ? "#263d32" : "#d97706",
                animationDelay: `${index * 95}ms`,
              }}
            />
          </span>
        );
      })}
    </div>
  );
}

export function GlobalProcessingIndicator() {
  const pathname = usePathname();
  const [visibleForPath, setVisibleForPath] = useState<string | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    pathnameRef.current = pathname;
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, [pathname]);

  useEffect(() => {
    function clearHideTimer() {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    }

    function handleLinkClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) {
        return;
      }

      const href = anchor.getAttribute("href");
      if (
        !href ||
        href.startsWith("#") ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download")
      ) {
        return;
      }

      try {
        const nextUrl = new URL(anchor.href, window.location.origin);
        if (
          nextUrl.origin === window.location.origin &&
          nextUrl.pathname !== window.location.pathname
        ) {
          clearHideTimer();
          setVisibleForPath(pathnameRef.current);
          hideTimerRef.current = window.setTimeout(() => {
            setVisibleForPath(null);
            hideTimerRef.current = null;
          }, MAX_OVERLAY_DURATION_MS);
        }
      } catch {
        // Ignore malformed URLs
      }
    }

    document.addEventListener("click", handleLinkClick, true);

    return () => {
      document.removeEventListener("click", handleLinkClick, true);
      clearHideTimer();
    };
  }, []);

  const navigating = visibleForPath !== null && visibleForPath === pathname;

  if (!navigating) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className="nav-blur-overlay pointer-events-none fixed inset-0 z-[100] grid place-items-center"
    >
      <div className="grid size-20 place-items-center rounded-2xl border border-[#263d32]/12 bg-white/80 shadow-[0_18px_40px_-18px_rgba(38,61,50,0.35)]">
        <RoundDotSpinner />
      </div>
    </div>
  );
}
