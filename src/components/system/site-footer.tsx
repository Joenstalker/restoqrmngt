import { cn } from "@/lib/utils";

export function SiteFooter({
  restaurantName,
  className,
}: {
  restaurantName?: string;
  className?: string;
}) {
  return (
    <footer
      className={cn(
        "border-t border-[#EAE6DF] bg-white/80 px-5 py-6 text-xs text-[#57534E] sm:px-8",
        className,
      )}
    >
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 text-center sm:flex-row sm:text-left">
        <p>
          &copy; 2026{" "}
          <span className="font-semibold text-[#1C1917]">
            {restaurantName || "Restaurant QR Menu & Ordering System"}
          </span>
          . All rights reserved.
        </p>
        <p>
          Developed by{" "}
          <span className="font-semibold text-[#1C1917]">
            Joenil Acero
          </span>
        </p>
      </div>
    </footer>
  );
}
