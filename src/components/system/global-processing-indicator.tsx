"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function GlobalProcessingIndicator() {
  const pathname = usePathname();
  const [activeCount, setActiveCount] = useState(0);
  const [navFromPath, setNavFromPath] = useState<string | null>(null);
  const navTimeoutRef = useRef<number | null>(null);
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    const originalFetch = window.fetch.bind(window);
    let mounted = true;

    window.fetch = async (...args) => {
      if (mounted) {
        setActiveCount((count) => count + 1);
      }
      try {
        return await originalFetch(...args);
      } finally {
        if (mounted) {
          setActiveCount((count) => Math.max(0, count - 1));
        }
      }
    };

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
      mounted = false;
      window.fetch = originalFetch;
      document.removeEventListener("click", handleLinkClick, true);
      if (navTimeoutRef.current !== null) {
        window.clearTimeout(navTimeoutRef.current);
      }
    };
  }, []);

  const navigating = navFromPath !== null && navFromPath === pathname;
  const visible = activeCount > 0 || navigating;

  if (!visible) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Processing"
      className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center bg-transparent backdrop-blur-[2px]"
    >
      <div className="flex items-center gap-3 bg-transparent px-2 py-1 drop-shadow-[0_2px_12px_rgba(255,255,255,0.95)]">
        <span className="flex items-end gap-1" aria-hidden="true">
          <span
            className="animate-process-wave h-3.5 w-1 rounded-full bg-[#263d32]"
            style={{ animationDelay: "0ms" }}
          />
          <span
            className="animate-process-wave h-5 w-1 rounded-full bg-[#d78a42]"
            style={{ animationDelay: "140ms" }}
          />
          <span
            className="animate-process-wave h-3.5 w-1 rounded-full bg-[#263d32]"
            style={{ animationDelay: "280ms" }}
          />
          <span
            className="animate-process-wave h-4.5 w-1 rounded-full bg-[#b46b33]"
            style={{ animationDelay: "420ms" }}
          />
        </span>

        <span className="flex items-center gap-1 text-xs font-bold tracking-[0.18em] text-[#263d32] uppercase">
          <span>Processing</span>
          <span className="flex items-center gap-0.5" aria-hidden="true">
            <span
              className="animate-process-dot size-1 rounded-full bg-[#d78a42]"
              style={{ animationDelay: "0ms" }}
            />
            <span
              className="animate-process-dot size-1 rounded-full bg-[#d78a42]"
              style={{ animationDelay: "200ms" }}
            />
            <span
              className="animate-process-dot size-1 rounded-full bg-[#d78a42]"
              style={{ animationDelay: "400ms" }}
            />
          </span>
        </span>
      </div>
    </div>
  );
}
