"use client";

import { Eye, User, X } from "lucide-react";
import { useState } from "react";
import Swal from "sweetalert2";
import { z } from "zod";
import { appRoles, type AppRole, type UserProfile } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/browser";

const roleSchema = z.enum(appRoles);

type AdminStaffProfile = UserProfile & {
  created_at?: string;
};

export function StaffManager({ profiles }: { profiles: AdminStaffProfile[] }) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AppRole>("staff");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<AdminStaffProfile | null>(
    null,
  );

  async function invokeFunction(body: Record<string, string>) {
    const supabase = createClient();
    const { error } = await supabase.functions.invoke("manage-staff", { body });
    if (error) {
      let detail = "Check your connection and administrator permissions, then try again.";
      const context = (error as { context?: Response }).context;
      if (context && typeof context.json === "function") {
        try {
          const payload = (await context.clone().json()) as { error?: string };
          if (payload?.error) {
            detail = payload.error;
          }
        } catch {
          if (error.message) {
            detail = error.message;
          }
        }
      } else if (error.message) {
        detail = error.message;
      }

      await Swal.fire({
        icon: "error",
        title: "Unable to update staff access",
        text: detail,
      });
      return false;
    }

    await Swal.fire({
      icon: "success",
      title: "Staff access updated",
      timer: 1300,
      showConfirmButton: false,
    });
    window.location.reload();
    return true;
  }

  async function inviteStaff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviting(true);
    const result = await invokeFunction({
      action: "invite",
      fullName,
      email,
      role,
    });
    setInviting(false);

    if (result) {
      setFullName("");
      setEmail("");
    }
  }

  async function updateRole(profile: UserProfile, nextRole: AppRole) {
    if (profile.role === nextRole) {
      return;
    }

    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Change staff role?",
      text: `${profile.full_name} will receive ${nextRole} permissions.`,
      showCancelButton: true,
      confirmButtonText: "Change role",
    });
    if (!confirmation.isConfirmed) {
      return;
    }

    setPendingId(profile.id);
    await invokeFunction({
      action: "set-role",
      userId: profile.id,
      role: nextRole,
    });
    setPendingId(null);
  }

  async function toggleActive(profile: UserProfile) {
    const nextActive = !profile.is_active;
    const confirmation = await Swal.fire({
      icon: "warning",
      title: nextActive ? "Activate staff account?" : "Deactivate staff account?",
      text: `${profile.full_name} will ${nextActive ? "regain" : "lose"} application access.`,
      showCancelButton: true,
      confirmButtonText: nextActive ? "Activate account" : "Deactivate account",
    });
    if (!confirmation.isConfirmed) {
      return;
    }

    setPendingId(profile.id);
    await invokeFunction({
      action: "set-active",
      userId: profile.id,
      isActive: String(nextActive),
    });
    setPendingId(null);
  }

  return (
    <div className="space-y-6">
      <form
        className="grid gap-3 rounded-xl border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={inviteStaff}
      >
        <label className="space-y-1 text-sm font-medium">
          <span>Full name</span>
          <input
            className="h-10 w-full rounded-lg border border-input px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            maxLength={100}
            minLength={2}
            onChange={(event) => setFullName(event.target.value)}
            required
            value={fullName}
          />
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>Email address</span>
          <input
            className="h-10 w-full rounded-lg border border-input px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>Role</span>
          <select
            className="h-10 w-full rounded-lg border border-input bg-white px-3"
            onChange={(event) => {
              const parsedRole = roleSchema.safeParse(event.target.value);
              if (parsedRole.success) {
                setRole(parsedRole.data);
              }
            }}
            value={role}
          >
            {appRoles.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <button
          className="h-10 self-end rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
          disabled={inviting}
          type="submit"
        >
          {inviting ? "Sending invite..." : "Invite staff"}
        </button>
      </form>

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <div className="grid grid-cols-2 gap-3 border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:grid-cols-[1fr_130px_100px_190px]">
          <span className="col-span-2 sm:col-span-1">Employee</span>
          <span className="hidden sm:block">Role</span>
          <span>Status</span>
          <span>Actions</span>
        </div>
        {profiles.map((profile) => (
          <div
            className="grid grid-cols-2 items-center gap-3 border-b border-border px-4 py-3 last:border-0 sm:grid-cols-[1fr_130px_100px_190px]"
            key={profile.id}
          >
            <button
              type="button"
              onClick={() => setSelectedProfile(profile)}
              className="col-span-2 flex min-w-0 items-center gap-3 text-left sm:col-span-1 group"
            >
              <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-secondary text-xs font-semibold text-primary">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name}
                    className="size-full object-cover"
                  />
                ) : (
                  <User aria-hidden="true" size={16} className="text-muted-foreground" />
                )}
              </span>
              <span className="min-w-0">
                <p className="truncate text-sm font-medium group-hover:underline">
                  {profile.full_name}
                </p>
                <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
              </span>
            </button>
            <label className="sr-only" htmlFor={`role-${profile.id}`}>
              Role for {profile.full_name}
            </label>
            <select
              className="h-9 w-full rounded-lg border border-input bg-white px-2 text-sm capitalize"
              disabled={pendingId === profile.id}
              id={`role-${profile.id}`}
              onChange={(event) => {
                const parsedRole = roleSchema.safeParse(event.target.value);
                if (parsedRole.success) {
                  updateRole(profile, parsedRole.data);
                }
              }}
              value={profile.role}
            >
              {appRoles.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted-foreground">
              {profile.is_active ? "Active" : "Inactive"}
            </span>
            <div className="flex items-center gap-2">
              <button
                className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-2 text-xs font-medium hover:bg-secondary"
                onClick={() => setSelectedProfile(profile)}
                type="button"
              >
                <Eye aria-hidden="true" size={13} />
                View
              </button>
              <button
                className="rounded-lg border border-border px-2.5 py-2 text-xs font-medium hover:bg-secondary disabled:opacity-60"
                disabled={pendingId === profile.id}
                onClick={() => toggleActive(profile)}
                type="button"
              >
                {profile.is_active ? "Deactivate" : "Activate"}
              </button>
            </div>
          </div>
        ))}
        {profiles.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No staff profiles are available.
          </p>
        ) : null}
      </div>

      {selectedProfile ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Profile for ${selectedProfile.full_name}`}
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-secondary">
                  {selectedProfile.avatar_url ? (
                    <img
                      src={selectedProfile.avatar_url}
                      alt={selectedProfile.full_name}
                      className="size-full object-cover"
                    />
                  ) : (
                    <User aria-hidden="true" size={28} className="text-muted-foreground" />
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-semibold">{selectedProfile.full_name}</h2>
                  <p className="text-sm text-muted-foreground">{selectedProfile.email}</p>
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
                <dt className="text-muted-foreground">Role</dt>
                <dd className="font-medium capitalize">{selectedProfile.role}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Status</dt>
                <dd className="font-medium">
                  {selectedProfile.is_active ? "Active" : "Inactive"}
                </dd>
              </div>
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
          </div>
        </div>
      ) : null}
    </div>
  );
}
