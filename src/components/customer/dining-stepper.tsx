"use client";

import { useEffect, useRef, useState } from "react";
import { Compass } from "lucide-react";
import type { CustomerGuideStep } from "@/lib/restaurant/schedule";

export function DiningStepper({
  steps,
}: {
  steps: CustomerGuideStep[];
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0.25);

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) {
      return;
    }

    let rafId = 0;
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mediaQuery.matches) {
      rafId = requestAnimationFrame(() => setProgress(1));
      return () => cancelAnimationFrame(rafId);
    }

    let isVisible = false;

    const updateProgress = () => {
      if (!node) {
        return;
      }
      const rect = node.getBoundingClientRect();
      const viewportH = window.innerHeight || 800;
      const start = viewportH * 0.85;
      const end = viewportH * 0.28;
      const raw = (start - rect.top) / Math.max(1, start - end);
      const clamped = Math.min(1, Math.max(0.18, raw));
      setProgress(clamped);
    };

    const onScroll = () => {
      if (!isVisible) {
        return;
      }
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateProgress);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? false;
        if (isVisible) {
          updateProgress();
        }
      },
      { threshold: 0.05 },
    );

    observer.observe(node);
    window.addEventListener("scroll", onScroll, { passive: true });
    updateProgress();

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(rafId);
    };
  }, []);

  if (steps.length === 0) {
    return null;
  }

  return (
    <section
      ref={sectionRef}
      id="guide"
      className="scroll-mt-24 mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8"
    >
      <div className="rounded-3xl border border-[#EAE6DF] bg-white p-6 shadow-[0_8px_30px_-24px_rgba(28,25,23,0.18)] sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.16em] text-[#D97706] uppercase">
              <Compass aria-hidden="true" size={14} />
              How it works
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-[-0.02em] text-[#1C1917] sm:text-3xl">
              How to dine &amp; order
            </h2>
          </div>
          <p className="text-xs text-[#57534E]">
            {steps.length} simple {steps.length === 1 ? "step" : "steps"} from arrival to checkout
          </p>
        </div>

        {/* Desktop horizontal progress track */}
        <div className="relative mt-7 hidden lg:block">
          <div
            aria-hidden="true"
            className="absolute top-4 right-8 left-8 h-0.5 overflow-hidden rounded-full bg-[#EAE6DF]"
          >
            <div
              style={{ transform: `scaleX(${progress})` }}
              className="h-full origin-left bg-[#D97706] transition-transform duration-150 ease-out"
            />
          </div>

          <div
            className="relative grid gap-5"
            style={{
              gridTemplateColumns: `repeat(${Math.min(steps.length, 6)}, minmax(0, 1fr))`,
            }}
          >
            {steps.map((step, index) => {
              const stepThreshold = (index + 0.35) / steps.length;
              const isReached = progress >= stepThreshold;

              return (
                <div key={`${index}-${step.title}`} className="pt-0.5">
                  <span
                    className={`grid size-8 place-items-center rounded-full border text-xs font-bold transition-colors ${
                      isReached
                        ? "border-[#D97706] bg-[#1C1917] text-white"
                        : "border-[#EAE6DF] bg-[#FAF9F6] text-[#57534E]"
                    }`}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="mt-4 text-sm font-semibold text-[#1C1917]">
                    {step.title}
                  </h3>
                  {step.description ? (
                    <p className="mt-1 text-xs leading-5 text-[#57534E]">
                      {step.description}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {/* Mobile & tablet vertical progress track */}
        <div className="relative mt-6 pl-8 lg:hidden">
          <div
            aria-hidden="true"
            className="absolute top-2 bottom-2 left-3.5 w-0.5 overflow-hidden rounded-full bg-[#EAE6DF]"
          >
            <div
              style={{ transform: `scaleY(${progress})` }}
              className="h-full origin-top bg-[#D97706] transition-transform duration-150 ease-out"
            />
          </div>

          <div className="space-y-5">
            {steps.map((step, index) => {
              const stepThreshold = (index + 0.35) / steps.length;
              const isReached = progress >= stepThreshold;

              return (
                <div key={`${index}-${step.title}`} className="relative">
                  <span
                    className={`absolute -left-8 grid size-7 place-items-center rounded-full border text-[11px] font-bold transition-colors ${
                      isReached
                        ? "border-[#D97706] bg-[#1C1917] text-white"
                        : "border-[#EAE6DF] bg-[#FAF9F6] text-[#57534E]"
                    }`}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="text-sm font-semibold text-[#1C1917]">
                    {step.title}
                  </h3>
                  {step.description ? (
                    <p className="mt-0.5 text-xs leading-5 text-[#57534E]">
                      {step.description}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
