"use client";

import { useState, useTransition } from "react";
import { QRCodeSVG } from "qrcode.react";
import Swal from "sweetalert2";
import {
  assignTableAction,
  createRestaurantTableAction,
} from "@/app/staff/actions";

type TableRecord = {
  id: string;
  table_number: string;
  public_code: string;
  status: "available" | "occupied" | "cleaning";
};

export function TableOperations({ tables }: { tables: TableRecord[] }) {
  const [tableNumber, setTableNumber] = useState("");
  const [joinUrl, setJoinUrl] = useState<string | null>(null);
  const [assignedTable, setAssignedTable] = useState<string | null>(null);
  const [tableQr, setTableQr] = useState<{ url: string; number: string } | null>(
    null,
  );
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

  return (
    <section className="space-y-6">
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
        <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-white p-6 text-center sm:flex-row sm:text-left">
          <QRCodeSVG value={tableQr.url} size={160} level="M" />
          <div>
            <h2 className="text-lg font-semibold">Permanent QR for table {tableQr.number}</h2>
            <p className="mt-1 max-w-lg text-sm leading-6 text-muted-foreground">
              This public QR opens the menu and identifies the table. It does
              not grant access to an active dining session.
            </p>
            <button
              className="mt-3 text-sm font-medium text-primary underline-offset-4 hover:underline"
              onClick={() => setTableQr(null)}
              type="button"
            >
              Hide table QR
            </button>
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
                  <span className="text-xs text-muted-foreground">In use</span>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
