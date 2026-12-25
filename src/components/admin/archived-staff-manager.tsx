"use client";

import {
  Archive,
  Eye,
  RotateCcw,
  Search,
  Trash2,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import Swal from "sweetalert2";
import {
  escapeHtml,
  invokeManageStaff,
  updateStaffStatusOrRole,
} from "@/lib/admin/staff-client";
import type { AdminStaffProfile } from "@/lib/admin/staff-queries";
import { roleLabels } from "@/lib/auth/roles";

export function ArchivedStaffManager({
  profiles,
  onNavigateActive,
}: {
  profiles: AdminStaffProfile[];
  onNavigateActive?: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [selectedProfile, setSelectedProfile] =
    useState<AdminStaffProfile | null>(null);

  const filteredProfiles = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return profiles;
    }
    return profiles.filter(
      (profile) =>
        profile.full_name.toLowerCase().includes(trimmed) ||
        profile.email.toLowerCase().includes(trimmed) ||
        profile.role.toLowerCase().includes(trimmed) ||
        roleLabels[profile.role].toLowerCase().includes(trimmed),
    );
  }, [profiles, query]);

  async function restoreStaff(profile: AdminStaffProfile) {
    const confirmation = await Swal.fire({
      icon: "question",
      title: "Restore staff account?",
      text: `${profile.full_name} will regain ${roleLabels[profile.role]} access and return to Active staff.`,
      showCancelButton: true,
      confirmButtonText: "Restore account",
    });
    if (!confirmation.isConfirmed) {
      return;
    }

    setPendingId(profile.id);
    const result = await updateStaffStatusOrRole({
      userId: profile.id,
      isActive: true,
    });
    setPendingId(null);

    if (!result.ok) {
      await Swal.fire({
        icon: "error",
        title: "Unable to restore staff account",
        text: result.error,
      });
      return;
    }

    await Swal.fire({
      icon: "success",
      title: "Staff account restored",
      text: `${profile.full_name} is now active again.`,
      timer: 1400,
      showConfirmButton: false,
    });
    router.refresh();
  }

  async function permanentlyDeleteStaff(profile: AdminStaffProfile) {
    const safeName = escapeHtml(profile.full_name);
    const safeEmail = escapeHtml(profile.email);

    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Permanently delete staff account?",
      html: `
        <div style="text-align:left;font-size:0.9rem;line-height:1.5;color:#374151;">
          <p style="margin-bottom:0.75rem;">
            You are about to permanently delete <strong>${safeName}</strong>
            (<span style="color:#6b7280;">${safeEmail}</span>).
          </p>
          <p style="margin-bottom:0.75rem;">
            This action <strong>cannot be undone</strong>. Their login account and profile will be removed forever. Historical orders, dining sessions, and payment records will be preserved.
          </p>
          <p style="margin-bottom:0.25rem;font-weight:600;color:#111827;">
            Type <code style="background:#fee2e2;color:#b91c1c;padding:0.1rem 0.35rem;border-radius:0.25rem;font-weight:700;">DELETE</code> below to confirm:
          </p>
        </div>
      `,
      input: "text",
      inputPlaceholder: "Type DELETE to confirm",
      inputAttributes: {
        autocapitalize: "off",
        autocomplete: "off",
        spellcheck: "false",
        "aria-label": "Type DELETE to confirm permanent deletion",
      },
      showCancelButton: true,
      confirmButtonText: "Delete permanently",
      confirmButtonColor: "#dc2626",
      cancelButtonText: "Cancel",
      reverseButtons: true,
      focusCancel: false,
      didOpen: () => {
        const confirmButton = Swal.getConfirmButton();
        const input = Swal.getInput();
        if (confirmButton) {
          confirmButton.disabled = true;
          confirmButton.style.opacity = "0.5";
          confirmButton.style.cursor = "not-allowed";
        }
        if (input && confirmButton) {
          input.addEventListener("input", () => {
            const isValid = input.value.trim() === "DELETE";
            confirmButton.disabled = !isValid;
            confirmButton.style.opacity = isValid ? "1" : "0.5";
            confirmButton.style.cursor = isValid ? "pointer" : "not-allowed";
          });
        }
      },
      preConfirm: (value) => {
        if (String(value ?? "").trim() !== "DELETE") {
          Swal.showValidationMessage(
            'Please type "DELETE" to confirm permanent deletion.',
          );
          return false;
        }
        return true;
      },
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    setPendingId(profile.id);
    const result = await invokeManageStaff({
      action: "delete",
      userId: profile.id,
    });
    setPendingId(null);

    if (!result.ok) {
      await Swal.fire({
        icon: "error",
        title: "Unable to delete staff account",
        text: result.error,
      });
      return;
    }

    if (selectedProfile?.id === profile.id) {
      setSelectedProfile(null);
    }

    await Swal.fire({
      icon: "success",
      title: "Staff account deleted",
      text: `${profile.full_name} has been permanently removed.`,
      timer: 1500,
      showConfirmButton: false,
    });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-800">
            <Archive aria-hidden="true" size={16} />
          </span>
          <div>
            <p className="text-sm font-semibold text-amber-950">
              Deactivated staff archive
            </p>
            <p className="mt-0.5 text-xs text-amber-900/80">
              Deactivated accounts cannot sign in to the system. Restore an account to give back access, or permanently delete it when no longer needed.
            </p>
          </div>
        </div>

        {profiles.length > 0 ? (
          <label className="relative block w-full sm:w-64">
            <span className="sr-only">Search archived staff</span>
            <Search
              aria-hidden="true"
              size={15}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, email, or role..."
              className="h-9 w-full rounded-lg border border-input bg-white pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <div className="grid grid-cols-2 gap-3 border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:grid-cols-[1fr_110px_130px_300px]">
          <span className="col-span-2 sm:col-span-1">Employee</span>
          <span className="hidden sm:block">Role</span>
          <span className="hidden sm:block">Deactivated</span>
          <span>Actions</span>
        </div>

        {filteredProfiles.map((profile) => (
          <div
            key={profile.id}
            className="grid grid-cols-2 items-center gap-3 border-b border-border px-4 py-3 last:border-0 sm:grid-cols-[1fr_110px_130px_300px]"
          >
            <button
              type="button"
              onClick={() => setSelectedProfile(profile)}
              className="group col-span-2 flex min-w-0 items-center gap-3 text-left sm:col-span-1"
            >
              <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-secondary text-xs font-semibold text-muted-foreground opacity-80">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name}
                    className="size-full object-cover grayscale"
                  />
                ) : (
                  <User
                    aria-hidden="true"
                    size={16}
                    className="text-muted-foreground"
                  />
                )}
              </span>
              <span className="min-w-0">
                <p className="truncate text-sm font-medium group-hover:underline">
                  {profile.full_name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {profile.email}
                </p>
              </span>
            </button>

            <span className="inline-flex w-fit items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-foreground">
              {roleLabels[profile.role]}
            </span>

            <span className="text-xs text-muted-foreground">
              {profile.deactivated_at
                ? new Date(profile.deactivated_at).toLocaleDateString()
                : "Archived"}
            </span>

            <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1">
              <button
                type="button"
                onClick={() => setSelectedProfile(profile)}
                className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-2 text-xs font-medium hover:bg-secondary"
              >
                <Eye aria-hidden="true" size={13} />
                View
              </button>
              <button
                type="button"
                disabled={pendingId === profile.id}
                onClick={() => restoreStaff(profile)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
              >
                <RotateCcw aria-hidden="true" size={13} />
                Restore
              </button>
              <button
                type="button"
                disabled={pendingId === profile.id}
                onClick={() => permanentlyDeleteStaff(profile)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
              >
                <Trash2 aria-hidden="true" size={13} />
                Delete permanently
              </button>
            </div>
          </div>
        ))}

        {profiles.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-secondary text-muted-foreground">
              <Archive aria-hidden="true" size={20} />
            </span>
            <p className="text-sm font-medium text-foreground">
              No archived staff accounts
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              When you deactivate a staff member, their account will appear here.
            </p>
            {onNavigateActive ? (
              <button
                type="button"
                onClick={onNavigateActive}
                className="mt-4 inline-flex items-center rounded-lg border border-border px-3.5 py-2 text-xs font-medium hover:bg-secondary"
              >
                Back to active staff
              </button>
            ) : (
              <Link
                href="/admin/staff"
                className="mt-4 inline-flex items-center rounded-lg border border-border px-3.5 py-2 text-xs font-medium hover:bg-secondary"
              >
                Back to active staff
              </Link>
            )}
          </div>
        ) : filteredProfiles.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No archived staff match &ldquo;{query}&rdquo;.
          </p>
        ) : null}
      </div>

      {selectedProfile ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Archived profile for ${selectedProfile.full_name}`}
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-secondary">
                  {selectedProfile.avatar_url ? (
                    <img
                      src={selectedProfile.avatar_url}
                      alt={selectedProfile.full_name}
                      className="size-full object-cover grayscale"
                    />
                  ) : (
                    <User
                      aria-hidden="true"
                      size={28}
                      className="text-muted-foreground"
                    />
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-semibold">
                    {selectedProfile.full_name}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {selectedProfile.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                aria-label="Close profile details"
                className="grid size-8 place-items-center rounded-full hover:bg-secondary"
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>

            <dl className="mt-6 space-y-3 border-t border-border pt-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Previous role</dt>
                <dd className="font-medium">
                  {roleLabels[selectedProfile.role]}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Status</dt>
                <dd className="font-medium text-amber-700">
                  Deactivated (Archived)
                </dd>
              </div>
              {selectedProfile.deactivated_at ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Deactivated on</dt>
                  <dd className="font-medium">
                    {new Date(
                      selectedProfile.deactivated_at,
                    ).toLocaleDateString()}
                  </dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Phone</dt>
                <dd className="font-medium">
                  {selectedProfile.phone || "Not provided"}
                </dd>
              </div>
              {selectedProfile.created_at ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Added</dt>
                  <dd className="font-medium">
                    {new Date(selectedProfile.created_at).toLocaleDateString()}
                  </dd>
                </div>
              ) : null}
              <div className="space-y-1 pt-2">
                <dt className="text-muted-foreground">Bio / Notes</dt>
                <dd className="rounded-lg bg-secondary/60 p-3 text-sm leading-relaxed">
                  {selectedProfile.bio || "No bio or notes added yet."}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                disabled={pendingId === selectedProfile.id}
                onClick={() => restoreStaff(selectedProfile)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
              >
                <RotateCcw aria-hidden="true" size={14} />
                Restore account
              </button>
              <button
                type="button"
                disabled={pendingId === selectedProfile.id}
                onClick={() => permanentlyDeleteStaff(selectedProfile)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
              >
                <Trash2 aria-hidden="true" size={14} />
                Delete permanently
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
