"use client";

import { useEffect } from "react";
import { CheckCircle2, Clock3, Minus, Plus, QrCode, UtensilsCrossed, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MenuItem } from "@/lib/menu/types";

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function MenuItemModal({
  item,
  quantity,
  serveLater,
  hasActiveSession,
  onClose,
  onChangeQuantity,
  onToggleServeLater,
}: {
  item: MenuItem | null;
  quantity: number;
  serveLater: boolean;
  hasActiveSession: boolean;
  onClose: () => void;
  onChangeQuantity: (itemId: string, delta: number) => void;
  onToggleServeLater: (itemId: string) => void;
}) {
  useEffect(() => {
    if (!item) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [item, onClose]);

  if (!item) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="menu-item-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-border bg-white shadow-2xl animate-in fade-in zoom-in-95 duration-150 sm:rounded-3xl">
        <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-[#efeee6]">
          {item.image_url ? (
            <img
              src={item.image_url}
              alt={item.name}
              className="size-full object-cover"
            />
          ) : (
            <div className="grid size-full place-items-center">
              <UtensilsCrossed
                aria-hidden="true"
                size={44}
                className="text-[#526557]/55"
              />
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dish preview"
            className="absolute top-3 right-3 grid size-9 place-items-center rounded-full bg-white/90 text-[#263d32] shadow-sm transition-colors hover:bg-white"
          >
            <X aria-hidden="true" size={18} />
          </button>

          <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#263d32]/90 px-3 py-1 text-[11px] font-medium text-white">
              {item.category_name}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                item.is_available
                  ? "bg-emerald-50/95 text-emerald-800"
                  : "bg-amber-50/95 text-amber-800"
              }`}
            >
              <CheckCircle2 aria-hidden="true" size={12} />
              {item.is_available ? "Available" : "Unavailable"}
            </span>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <h3
              id="menu-item-modal-title"
              className="text-xl font-semibold tracking-tight text-[#263d32]"
            >
              {item.name}
            </h3>
            <p className="shrink-0 text-lg font-bold text-[#263d32]">
              {pesoFormatter.format(item.price)}
            </p>
          </div>

          <p className="text-sm leading-6 text-muted-foreground">
            {item.description || "Freshly prepared to order by our kitchen."}
          </p>

          {quantity > 0 ? (
            <button
              type="button"
              onClick={() => onToggleServeLater(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                serveLater
                  ? "border-[#b46b33]/40 bg-[#b46b33]/10 text-[#8a4d1f]"
                  : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground"
              }`}
            >
              <Clock3 aria-hidden="true" size={13} />
              {serveLater ? "Serve later (Dessert)" : "Serve now"}
            </button>
          ) : null}

          {!hasActiveSession ? (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-50/70 p-3.5 text-xs text-[#263d32]">
              <QrCode
                aria-hidden="true"
                size={16}
                className="mt-0.5 shrink-0 text-[#b46b33]"
              />
              <p className="leading-5 text-muted-foreground">
                Browsing the public menu. You can shortlist dishes below; ask
                staff to assign a table and scan your table QR to submit an
                order.
              </p>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border bg-[#faf9f5] px-5 py-4 sm:px-6">
          {!item.is_available ? (
            <p className="w-full text-center text-sm font-medium text-muted-foreground">
              Currently unavailable for ordering
            </p>
          ) : quantity > 0 ? (
            <>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onChangeQuantity(item.id, -1)}
                  aria-label={`Remove one ${item.name}`}
                  className="grid size-10 place-items-center rounded-full border border-border bg-white hover:bg-secondary"
                >
                  <Minus aria-hidden="true" size={15} />
                </button>
                <span className="w-6 text-center text-sm font-semibold text-[#263d32]">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => onChangeQuantity(item.id, 1)}
                  aria-label={`Add one ${item.name}`}
                  className="grid size-10 place-items-center rounded-full border border-border bg-white hover:bg-secondary"
                >
                  <Plus aria-hidden="true" size={15} />
                </button>
              </div>
              <Button
                type="button"
                onClick={onClose}
                className="h-10 rounded-full bg-[#263d32] px-6 text-sm font-semibold text-white hover:bg-[#385746]"
              >
                Done · {pesoFormatter.format(item.price * quantity)}
              </Button>
            </>
          ) : (
            <Button
              type="button"
              onClick={() => onChangeQuantity(item.id, 1)}
              className="h-11 w-full rounded-full bg-[#263d32] text-sm font-semibold text-white hover:bg-[#385746]"
            >
              <Plus aria-hidden="true" size={16} />
              {hasActiveSession ? "Add to order" : "Add to order list"} ·{" "}
              {pesoFormatter.format(item.price)}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
