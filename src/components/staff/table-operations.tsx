"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Pencil,
  Printer,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import Swal from "sweetalert2";
import {
  createRestaurantTableAction,
  deleteRestaurantTableAction,
  updateRestaurantTableAction,
} from "@/app/staff/actions";
import { createClient } from "@/lib/supabase/browser";

type TableRecord = {
  id: string;
  table_number: string;
  public_code: string;
  status: "available" | "occupied" | "cleaning";
};

function formatTableLabel(tableNumber: string): string {
  return /^table\s+/i.test(tableNumber.trim())
    ? tableNumber.trim()
    : `Table ${tableNumber.trim()}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function TableOperations({
  tables,
  initialExpiryMinutes = 30,
  restaurantName = "Restaurant",
}: {
  tables: TableRecord[];
  initialExpiryMinutes?: number;
  restaurantName?: string;
}) {
  const router = useRouter();
  const [tableNumber, setTableNumber] = useState("");
  const [expiryMinutes, setExpiryMinutes] = useState(
    String(initialExpiryMinutes),
  );
  const [savingExpiry, setSavingExpiry] = useState(false);
  const [tableQr, setTableQr] = useState<{ url: string; label: string } | null>(
    null,
  );
  const [copiedLink, setCopiedLink] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!tables.some((table) => table.status === "occupied")) {
      return;
    }

    const supabase = createClient();
    const interval = window.setInterval(() => {
      void supabase.rpc("release_expired_table_sessions").then(({ data, error }) => {
        if (!error && typeof data === "number" && data > 0) {
          router.refresh();
        }
      });
    }, 60_000);

    return () => {
      window.clearInterval(interval);
    };
  }, [router, tables]);

  function createTable() {
    startTransition(async () => {
      const result = await createRestaurantTableAction(tableNumber);
      if (result.error) {
        await Swal.fire({
          icon: "error",
          title: "Unable to create table",
          text: result.error,
        });
        return;
      }

      setTableNumber("");
      await Swal.fire({
        icon: "success",
        title: "Table created",
        text: "Print its QR code so guests can scan and start ordering.",
      });
      window.location.reload();
    });
  }

  async function saveExpirySetting(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const minutes = Number(expiryMinutes);
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 240) {
      await Swal.fire({
        icon: "error",
        title: "Invalid expiry",
        text: "Enter a whole number between 5 and 240 minutes.",
      });
      return;
    }

    setSavingExpiry(true);
    const supabase = createClient();
    const { error } = await supabase.rpc("update_qr_idle_expiry", {
      p_minutes: minutes,
    });
    setSavingExpiry(false);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to save expiry",
        text: error.message,
      });
      return;
    }

    await Swal.fire({
      icon: "success",
      title: `QR idle expiry set to ${minutes} minutes`,
      timer: 1300,
      showConfirmButton: false,
    });
    router.refresh();
  }

  async function releaseTable(table: TableRecord) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: `Release Table ${table.table_number}?`,
      text: "This closes the current session and resets the table to available.",
      showCancelButton: true,
      confirmButtonText: "Release table",
    });
    if (!confirmation.isConfirmed) {
      return;
    }

    const supabase = createClient();
    const { error } = await supabase.rpc("release_table_session", {
      p_table_id: table.id,
    });
    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to release table",
        text: error.message,
      });
      return;
    }

    router.refresh();
  }

  async function editTable(table: TableRecord) {
    const result = await Swal.fire({
      title: `Update ${formatTableLabel(table.table_number)}`,
      html: `
        <div style="text-align:left;display:grid;gap:12px;">
          <label style="display:grid;gap:4px;font-size:13px;font-weight:600;">
            <span>Table name / number</span>
            <input id="swal-table-number" class="swal2-input" style="margin:0;width:100%;" maxlength="20" value="${escapeHtml(table.table_number)}" />
          </label>
          <label style="display:grid;gap:4px;font-size:13px;font-weight:600;">
            <span>Status</span>
            <select id="swal-table-status" class="swal2-select" style="margin:0;width:100%;">
              <option value="available" ${table.status === "available" ? "selected" : ""}>Available</option>
              <option value="cleaning" ${table.status === "cleaning" ? "selected" : ""}>Cleaning</option>
              <option value="occupied" ${table.status === "occupied" ? "selected" : ""}>Occupied</option>
            </select>
          </label>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: "Save changes",
      preConfirm: () => {
        const numberInput = document.getElementById(
          "swal-table-number",
        ) as HTMLInputElement | null;
        const statusSelect = document.getElementById(
          "swal-table-status",
        ) as HTMLSelectElement | null;
        const nextNumber = numberInput?.value.trim() ?? "";
        const nextStatus = (statusSelect?.value ?? table.status) as
          | "available"
          | "occupied"
          | "cleaning";

        if (!nextNumber || nextNumber.length > 20) {
          Swal.showValidationMessage(
            "Enter a table name/number between 1 and 20 characters.",
          );
          return false;
        }
        return { nextNumber, nextStatus };
      },
    });

    if (!result.isConfirmed || !result.value) {
      return;
    }

    const response = await updateRestaurantTableAction(
      table.id,
      result.value.nextNumber,
      result.value.nextStatus,
    );

    if (response.error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to update table",
        text: response.error,
      });
      return;
    }

    await Swal.fire({
      icon: "success",
      title: "Table updated",
      timer: 1200,
      showConfirmButton: false,
    });
    router.refresh();
  }

  async function deleteTable(table: TableRecord) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: `Delete ${formatTableLabel(table.table_number)}?`,
      text: "This permanently removes the table and its QR code. Tables with past dining history cannot be deleted.",
      showCancelButton: true,
      confirmButtonText: "Delete table",
      confirmButtonColor: "#dc2626",
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    const response = await deleteRestaurantTableAction(table.id);
    if (response.error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to delete table",
        text: response.error,
      });
      return;
    }

    await Swal.fire({
      icon: "success",
      title: "Table deleted",
      timer: 1200,
      showConfirmButton: false,
    });
    router.refresh();
  }

  function printTableQr() {
    window.print();
  }

  async function copyTableLink(url: string) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = url;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        document.body.removeChild(textarea);
        if (!copied) {
          throw new Error("Copy command failed");
        }
      }
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      await Swal.fire({
        icon: "info",
        title: "Table ordering URL",
        text: url,
      });
    }
  }

  return (
    <section className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        <form
          className="flex flex-col gap-3 rounded-xl border border-border bg-white p-4 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            createTable();
          }}
        >
          <label className="flex-1 space-y-1 text-sm font-medium">
            <span>Add a restaurant table</span>
            <input
              className="h-10 w-full rounded-lg border border-input px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              maxLength={20}
              onChange={(event) => setTableNumber(event.target.value)}
              placeholder="For example, 1 or Patio A"
              value={tableNumber}
            />
          </label>
          <button
            className="h-10 self-end rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
            disabled={isPending}
            type="submit"
          >
            Add table
          </button>
        </form>

        <form
          className="flex flex-col gap-3 rounded-xl border border-border bg-white p-4 sm:flex-row"
          onSubmit={saveExpirySetting}
        >
          <label className="flex-1 space-y-1 text-sm font-medium">
            <span>QR idle expiry if no order placed (minutes)</span>
            <input
              type="number"
              min={5}
              max={240}
              value={expiryMinutes}
              onChange={(event) => setExpiryMinutes(event.target.value)}
              className="h-10 w-full rounded-lg border border-input px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <button
            className="h-10 self-end rounded-lg border border-border px-4 text-sm font-medium hover:bg-secondary disabled:opacity-60"
            disabled={savingExpiry}
            type="submit"
          >
            {savingExpiry ? "Saving..." : "Save expiry"}
          </button>
        </form>
      </div>

      {tableQr ? (
        <div className="flex flex-col items-center gap-6 rounded-2xl border border-border bg-white p-6 text-center sm:flex-row sm:text-left print:border-2 print:border-black">
          <div className="rounded-2xl border border-border bg-white p-4">
            <QRCodeSVG value={tableQr.url} size={180} level="M" />
            <p className="mt-2 text-center text-xs font-bold tracking-wider uppercase">
              {restaurantName} · {tableQr.label}
            </p>
          </div>
          <div>
            <h2 className="text-lg font-semibold">
              Printable QR for {tableQr.label}
            </h2>
            <p className="mt-1 max-w-lg text-sm leading-6 text-muted-foreground">
              Print and place this QR on {tableQr.label}. When seated guests
              scan it, their session starts automatically (expires after{" "}
              {expiryMinutes} minutes if no order is placed).
            </p>
            <div className="mt-3 rounded-lg border border-border bg-secondary/50 px-3 py-2 font-mono text-xs break-all text-muted-foreground print:hidden">
              {tableQr.url}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3 sm:justify-start print:hidden">
              <button
                type="button"
                onClick={printTableQr}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
              >
                <Printer aria-hidden="true" size={15} />
                Print QR card
              </button>
              <button
                type="button"
                onClick={() => copyTableLink(tableQr.url)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-white px-3 text-sm font-medium hover:bg-secondary"
              >
                {copiedLink ? (
                  <>
                    <Check aria-hidden="true" size={15} className="text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy aria-hidden="true" size={15} />
                    Copy link
                  </>
                )}
              </button>
              <a
                href={tableQr.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-white px-3 text-sm font-medium hover:bg-secondary"
              >
                <ExternalLink aria-hidden="true" size={15} />
                Open link
              </a>
              <button
                className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                onClick={() => setTableQr(null)}
                type="button"
              >
                Hide table QR
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <div className="grid grid-cols-[1fr_auto_auto] gap-4 border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <span>Table</span>
          <span>Status</span>
          <span>Action</span>
        </div>
        {tables.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No tables have been configured yet.
          </p>
        ) : (
          tables.map((table) => (
            <div
              className="grid grid-cols-[1fr_auto_auto] items-center gap-4 border-b border-border px-4 py-3 last:border-0"
              key={table.id}
            >
              <div>
                <p className="font-medium">{formatTableLabel(table.table_number)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Public QR code: {table.public_code}
                </p>
              </div>
              <span className="rounded-full bg-secondary px-2.5 py-1 text-xs capitalize">
                {table.status}
              </span>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  className="rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-secondary"
                  onClick={() =>
                    setTableQr({
                      label: formatTableLabel(table.table_number),
                      url: `${window.location.origin}/menu?table=${table.public_code}`,
                    })
                  }
                  type="button"
                >
                  QR
                </button>
                <button
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-secondary"
                  onClick={() => editTable(table)}
                  type="button"
                >
                  <Pencil aria-hidden="true" size={14} />
                  Edit
                </button>
                {table.status !== "available" ? (
                  <button
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-secondary"
                    onClick={() => releaseTable(table)}
                    type="button"
                  >
                    <RotateCcw aria-hidden="true" size={14} />
                    Release
                  </button>
                ) : null}
                <button
                  className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/30 px-3 py-2 text-sm font-medium text-destructive hover:bg-destructive/5"
                  onClick={() => deleteTable(table)}
                  type="button"
                >
                  <Trash2 aria-hidden="true" size={14} />
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
