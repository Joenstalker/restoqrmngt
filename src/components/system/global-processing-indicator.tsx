"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandWaveBars } from "@/components/system/brand-loader";

export function GlobalProcessingIndicator() {
  const pathname = usePathname();
  const [navFromPath, setNavFromPath] = useState<string | null>(null);
  const navTimeoutRef = useRef<number | null>(null);
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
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
          const originPath = pathnameRef.current;
          setNavFromPath(originPath);
          if (navTimeoutRef.current !== null) {
            window.clearTimeout(navTimeoutRef.current);
          }
          navTimeoutRef.current = window.setTimeout(() => {
            setNavFromPath(null);
          }, 8000);
        }
      } catch {
        // Ignore malformed URLs
      }
    }

    document.addEventListener("click", handleLinkClick, true);

    return () => {
      document.removeEventListener("click", handleLinkClick, true);
      if (navTimeoutRef.current !== null) {
        window.clearTimeout(navTimeoutRef.current);
      }
    };
  }, []);

  const navigating = navFromPath !== null && navFromPath === pathname;

  if (!navigating) {
    return null;
  }

  return (
    <>
      <div
        role="progressbar"
        aria-label="Loading page"
        className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-1 overflow-hidden bg-[#263d32]/12"
      >
        <div className="animate-process-slide h-full w-1/3 rounded-full bg-gradient-to-r from-[#263d32] via-[#D97706] to-[#10B981]" />
      </div>

      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[100] inline-flex items-center gap-2.5 rounded-full border border-[#263d32]/15 bg-white/92 px-4 py-2 text-[#263d32] shadow-[0_14px_34px_-12px_rgba(38,61,50,0.45)] backdrop-blur-md"
      >
        <BrandWaveBars className="h-3.5 text-[#D97706]" />
        <span className="text-xs font-semibold tracking-tight">
          Loading view...
        </span>
      </div>
    </>
  );
}
