import { cn } from "@/lib/utils";

export function SiteFooter({
  restaurantName,
  className,
}: {
  restaurantName?: string;
  className?: string;
}) {
  const year = new Date().getFullYear();

  return (
    <footer
      className={cn(
        "border-t border-[#263d32]/10 bg-[#f5f4ee]/70 px-5 py-6 text-xs text-muted-foreground sm:px-8",
        className,
      )}
    >
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 text-center sm:flex-row sm:text-left">
        <p>
          &copy; {year}{" "}
          <span className="font-medium text-[#263d32]">
            {restaurantName || "Restaurant QR Menu & Ordering System"}
          </span>
          . All rights reserved.
        </p>
        <p>
          Developed by{" "}
          <span className="font-semibold text-[#263d32]">
            Joenil P. Acero, Developer
          </span>
        </p>
      </div>
    </footer>
  );
}
