"use client";

import { useState } from "react";
import Swal from "sweetalert2";
import { z } from "zod";
import { appRoles, type AppRole, type UserProfile } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/browser";

const roleSchema = z.enum(appRoles);

export function StaffManager({ profiles }: { profiles: UserProfile[] }) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AppRole>("staff");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);

  async function invokeFunction(body: Record<string, string>) {
    const supabase = createClient();
    const { error } = await supabase.functions.invoke("manage-staff", { body });
    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to update staff access",
        text: "Check your connection and administrator permissions, then try again.",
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
        <div className="grid grid-cols-2 gap-3 border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:grid-cols-[1fr_130px_130px_110px]">
          <span className="col-span-2 sm:col-span-1">Employee</span>
          <span className="hidden sm:block">Role</span>
          <span>Status</span>
          <span>Access</span>
        </div>
        {profiles.map((profile) => (
          <div
            className="grid grid-cols-2 items-center gap-3 border-b border-border px-4 py-3 last:border-0 sm:grid-cols-[1fr_130px_130px_110px]"
            key={profile.id}
          >
            <div className="col-span-2 min-w-0 sm:col-span-1">
              <p className="truncate text-sm font-medium">{profile.full_name}</p>
              <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
            </div>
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
            <button
              className="rounded-lg border border-border px-2.5 py-2 text-xs font-medium hover:bg-secondary disabled:opacity-60"
              disabled={pendingId === profile.id}
              onClick={() => toggleActive(profile)}
              type="button"
            >
              {profile.is_active ? "Deactivate" : "Activate"}
            </button>
          </div>
        ))}
        {profiles.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No staff profiles are available.
          </p>
        ) : null}
      </div>
    </div>
  );
}
