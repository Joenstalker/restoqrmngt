"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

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
    <div
      role="progressbar"
      aria-label="Loading page"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-1 overflow-hidden bg-[#D97706]/15"
    >
      <div className="h-full w-1/3 animate-pulse rounded-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#D97706] [animation:process-slide_1.1s_ease-in-out_infinite]" />
    </div>
  );
}
