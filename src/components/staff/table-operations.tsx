"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Copy, ExternalLink, Printer, RotateCcw } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import Swal from "sweetalert2";
import {
  assignTableAction,
  createRestaurantTableAction,
} from "@/app/staff/actions";
import { createClient } from "@/lib/supabase/browser";

type TableRecord = {
  id: string;
  table_number: string;
  public_code: string;
  status: "available" | "occupied" | "cleaning";
};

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
  const [joinUrl, setJoinUrl] = useState<string | null>(null);
  const [assignedTable, setAssignedTable] = useState<string | null>(null);
  const [tableQr, setTableQr] = useState<{ url: string; number: string } | null>(
    null,
  );
  const [copiedLink, setCopiedLink] = useState(false);
  const [isPending, startTransition] = useTransition();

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
        text: "The table is now available for staff assignment.",
      });
      window.location.reload();
    });
  }

  function assignTable(table: TableRecord) {
    startTransition(async () => {
      const result = await assignTableAction(table.id);
      if (result.error || !result.joinToken) {
        await Swal.fire({
          icon: "error",
          title: "Unable to assign table",
          text: result.error ?? "The session could not be started.",
        });
        return;
      }

      setAssignedTable(result.tableNumber);
      setJoinUrl(
        `${window.location.origin}/table/join#${result.joinToken}`,
      );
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
    const { error } = await supabase
      .from("restaurant_settings")
      .update({ qr_idle_expiry_minutes: minutes })
      .eq("id", 1);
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

  function printTableQr() {
    window.print();
  }

  async function copyTableLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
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

      {joinUrl ? (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-primary/20 bg-white p-6 text-center sm:flex-row sm:text-left">
          <QRCodeSVG value={joinUrl} size={160} level="M" />
          <div>
            <h2 className="text-lg font-semibold">
              Session QR for table {assignedTable}
            </h2>
            <p className="mt-1 max-w-lg text-sm leading-6 text-muted-foreground">
              Share this staff-generated code with the guests at the table. It
              authorizes devices to join this active dining session.
            </p>
            <button
              className="mt-3 text-sm font-medium text-primary underline-offset-4 hover:underline"
              onClick={() => {
                setJoinUrl(null);
                setAssignedTable(null);
              }}
              type="button"
            >
              Hide session QR
            </button>
          </div>
        </div>
      ) : null}

      {tableQr ? (
        <div className="flex flex-col items-center gap-6 rounded-2xl border border-border bg-white p-6 text-center sm:flex-row sm:text-left print:border-2 print:border-black">
          <div className="rounded-2xl border border-border bg-white p-4">
            <QRCodeSVG value={tableQr.url} size={180} level="M" />
            <p className="mt-2 text-center text-xs font-bold tracking-wider uppercase">
              {restaurantName} · Table {tableQr.number}
            </p>
          </div>
          <div>
            <h2 className="text-lg font-semibold">
              Printable QR for Table {tableQr.number}
            </h2>
            <p className="mt-1 max-w-lg text-sm leading-6 text-muted-foreground">
              Print and place this QR on Table {tableQr.number}. When seated
              guests scan it, they are automatically taken to the menu for Table{" "}
              {tableQr.number} (expires after {expiryMinutes} minutes if no order
              is placed).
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
                <p className="font-medium">Table {table.table_number}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Public QR code: {table.public_code}
                </p>
              </div>
              <span className="rounded-full bg-secondary px-2.5 py-1 text-xs capitalize">
                {table.status}
              </span>
              <div className="flex items-center gap-2">
                <button
                  className="rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-secondary"
                  onClick={() =>
                    setTableQr({
                      number: table.table_number,
                      url: `${window.location.origin}/menu?table=${table.public_code}`,
                    })
                  }
                  type="button"
                >
                  QR
                </button>
                {table.status === "available" ? (
                  <button
                    className="rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-secondary disabled:opacity-60"
                    disabled={isPending}
                    onClick={() => assignTable(table)}
                    type="button"
                  >
                    Assign
                  </button>
                ) : (
                  <button
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-secondary"
                    onClick={() => releaseTable(table)}
                    type="button"
                  >
                    <RotateCcw aria-hidden="true" size={14} />
                    Release
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
