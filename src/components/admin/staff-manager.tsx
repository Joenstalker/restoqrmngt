"use client";

import {
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Shield,
  User,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Swal from "sweetalert2";
import { z } from "zod";
import {
  invokeManageStaff,
  updateStaffStatusOrRole,
} from "@/lib/admin/staff-client";
import type { AdminStaffProfile } from "@/lib/admin/staff-queries";
import {
  appPermissions,
  appRoles,
  defaultRolePermissions,
  permissionDetails,
  roleLabels,
  type AppPermission,
  type AppRole,
  type UserProfile,
} from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/browser";
import { cn } from "@/lib/utils";

const roleSchema = z.enum(appRoles);

const permissionGroups: {
  id: string;
  title: string;
  description: string;
  permissions: AppPermission[];
}[] = [
  {
    id: "reception",
    title: "Reception & Floor Operations",
    description: "Table QR management, order confirmation, serving, and completion.",
    permissions: [
      "manage_tables",
      "order_confirm",
      "order_cancel",
      "order_serve",
      "order_payment",
      "order_complete",
    ],
  },
  {
    id: "kitchen",
    title: "Kitchen Management",
    description: "Kitchen Display access and food preparation stages.",
    permissions: ["view_kitchen", "order_prepare", "order_ready"],
  },
  {
    id: "menu",
    title: "Menu Management",
    description:
      "View menu dashboard, add dishes/categories, edit details, toggle availability, and delete items.",
    permissions: [
      "menu_view",
      "menu_create",
      "menu_edit",
      "menu_availability",
      "menu_delete",
    ],
  },
  {
    id: "admin",
    title: "Administration & Configuration",
    description:
      "Overview, staff accounts, restaurant settings, and reports.",
    permissions: [
      "view_overview",
      "manage_staff",
      "manage_settings",
      "view_reports",
    ],
  },
];

export function StaffManager({
  profiles,
  onNavigateArchived,
}: {
  profiles: AdminStaffProfile[];
  onNavigateArchived?: () => void;
}) {
  const router = useRouter();
  const [addMode, setAddMode] = useState<"invite" | "create">("invite");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<AppRole>("staff");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<AdminStaffProfile | null>(
    null,
  );
  const [rbacProfile, setRbacProfile] = useState<AdminStaffProfile | null>(null);
  const [draftPermissions, setDraftPermissions] = useState<AppPermission[]>([]);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    reception: true,
    kitchen: true,
    menu: false,
    admin: false,
  });
  const [savingRbac, setSavingRbac] = useState(false);
  const [globalPermission, setGlobalPermission] =
    useState<AppPermission>("view_kitchen");
  const [applyingGlobal, setApplyingGlobal] = useState(false);

  async function addStaff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviting(true);

    const body: Record<string, string> =
      addMode === "invite"
        ? {
            action: "invite",
            fullName: fullName.trim(),
            email: email.trim(),
            role,
          }
        : {
            action: "create",
            fullName: fullName.trim(),
            email: email.trim(),
            role,
            password,
          };

    const result = await invokeManageStaff(body);
    setInviting(false);

    if (!result.ok) {
      await Swal.fire({
        icon: "error",
        title:
          addMode === "invite"
            ? "Unable to invite staff"
            : "Unable to create staff account",
        text: result.error,
      });
      return;
    }

    const addedName = fullName.trim();
    setFullName("");
    setEmail("");
    setPassword("");
    setShowPassword(false);

    await Swal.fire({
      icon: "success",
      title: addMode === "invite" ? "Invitation sent" : "Staff account created",
      text:
        addMode === "invite"
          ? `${addedName} has been invited and can set their password from the email link.`
          : `${addedName} can now sign in with their email and temporary password.`,
      timer: 1800,
      showConfirmButton: false,
    });
    router.refresh();
  }

  async function updateRole(profile: UserProfile, nextRole: AppRole) {
    if (profile.role === nextRole) {
      return;
    }

    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Change staff role?",
      text: `${profile.full_name} will receive ${roleLabels[nextRole]} permissions.`,
      showCancelButton: true,
      confirmButtonText: "Change role",
    });
    if (!confirmation.isConfirmed) {
      return;
    }

    setPendingId(profile.id);
    const result = await updateStaffStatusOrRole({
      userId: profile.id,
      role: nextRole,
    });
    setPendingId(null);

    if (!result.ok) {
      await Swal.fire({
        icon: "error",
        title: "Unable to update staff role",
        text: result.error,
      });
      return;
    }

    await Swal.fire({
      icon: "success",
      title: "Staff role updated",
      timer: 1300,
      showConfirmButton: false,
    });
    router.refresh();
  }

  async function deactivateStaff(profile: UserProfile) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Deactivate staff account?",
      text: `${profile.full_name} will lose application access and be moved to Archived staff.`,
      showCancelButton: true,
      confirmButtonText: "Deactivate account",
      confirmButtonColor: "#d97706",
    });
    if (!confirmation.isConfirmed) {
      return;
    }

    setPendingId(profile.id);
    const result = await updateStaffStatusOrRole({
      userId: profile.id,
      isActive: false,
    });
    setPendingId(null);

    if (!result.ok) {
      await Swal.fire({
        icon: "error",
        title: "Unable to deactivate staff",
        text: result.error,
      });
      return;
    }

    const nextStep = await Swal.fire({
      icon: "success",
      title: "Staff account archived",
      text: `${profile.full_name} has been deactivated and moved to Archived staff.`,
      showCancelButton: true,
      confirmButtonText: "View archived",
      cancelButtonText: "Stay here",
    });

    if (nextStep.isConfirmed) {
      router.refresh();
      if (onNavigateArchived) {
        onNavigateArchived();
      } else {
        router.push("/admin/staff/archived");
      }
      return;
    }
    router.refresh();
  }

  function openRbacModal(profile: AdminStaffProfile) {
    setRbacProfile(profile);
    setDraftPermissions([...profile.permissions]);
    setOpenGroups({
      reception: true,
      kitchen: true,
      menu: false,
      admin: false,
    });
  }

  function toggleGroupOpen(groupId: string) {
    setOpenGroups((current) => ({
      ...current,
      [groupId]: !current[groupId],
    }));
  }

  function setGroupPermissions(groupPermissions: AppPermission[], enable: boolean) {
    setDraftPermissions((current) => {
      if (enable) {
        return Array.from(new Set([...current, ...groupPermissions]));
      }
      const removeSet = new Set(groupPermissions);
      return current.filter((perm) => !removeSet.has(perm));
    });
  }

  function toggleDraftPermission(permission: AppPermission) {
    setDraftPermissions((current) =>
      current.includes(permission)
        ? current.filter((item) => item !== permission)
        : [...current, permission],
    );
  }

  async function saveUserPermissions() {
    if (!rbacProfile) {
      return;
    }

    setSavingRbac(true);
    const supabase = createClient();
    const { error } = await supabase.rpc("admin_set_user_permissions", {
      p_target_id: rbacProfile.id,
      p_permissions: draftPermissions,
    });
    setSavingRbac(false);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to save permissions",
        text: error.message || "Administrator permission required.",
      });
      return;
    }

    setRbacProfile(null);
    await Swal.fire({
      icon: "success",
      title: "Permissions updated",
      timer: 1300,
      showConfirmButton: false,
    });
    router.refresh();
  }

  async function applyGlobalPermission(enabled: boolean) {
    const label = permissionDetails[globalPermission].label;
    const confirmation = await Swal.fire({
      icon: "warning",
      title: enabled
        ? `Grant "${label}" to all active users?`
        : `Revoke "${label}" from non-admin users?`,
      text: enabled
        ? "Every active staff and kitchen account will receive this permission."
        : "Non-admin accounts will lose this permission. Admin accounts keep full access.",
      showCancelButton: true,
      confirmButtonText: enabled ? "Grant to all" : "Revoke from non-admins",
    });
    if (!confirmation.isConfirmed) {
      return;
    }

    setApplyingGlobal(true);
    const supabase = createClient();
    const { error } = await supabase.rpc("admin_grant_permission_to_all", {
      p_permission: globalPermission,
      p_enabled: enabled,
    });
    setApplyingGlobal(false);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to update global permissions",
        text: error.message || "Administrator permission required.",
      });
      return;
    }

    await Swal.fire({
      icon: "success",
      title: "Global permissions updated",
      timer: 1300,
      showConfirmButton: false,
    });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <form
        className="space-y-4 rounded-xl border border-border bg-white p-4"
        onSubmit={addStaff}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold">Add new staff</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {addMode === "invite"
                ? "Send an email invitation so the employee can set their own password."
                : "Create an active account immediately with a temporary password (recommended if email invites are rate-limited)."}
            </p>
          </div>
          <div
            className="inline-flex w-fit rounded-lg border border-border bg-secondary/50 p-1"
            role="tablist"
            aria-label="Staff creation method"
          >
            <button
              type="button"
              role="tab"
              aria-selected={addMode === "invite"}
              onClick={() => setAddMode("invite")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                addMode === "invite"
                  ? "bg-white text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Mail aria-hidden="true" size={13} />
              Invite by email
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={addMode === "create"}
              onClick={() => setAddMode("create")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                addMode === "create"
                  ? "bg-white text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <KeyRound aria-hidden="true" size={13} />
              Set password
            </button>
          </div>
        </div>

        <div
          className={cn(
            "grid gap-3 sm:grid-cols-2",
            addMode === "create" ? "lg:grid-cols-5" : "lg:grid-cols-4",
          )}
        >
          <label className="space-y-1 text-sm font-medium">
            <span>Full name</span>
            <input
              className="h-10 w-full rounded-lg border border-input px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              maxLength={100}
              minLength={2}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="e.g. Maria Santos"
              required
              value={fullName}
            />
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>Email address</span>
            <input
              className="h-10 w-full rounded-lg border border-input px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="maria@example.com"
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
                  {roleLabels[option]}
                </option>
              ))}
            </select>
          </label>
          {addMode === "create" ? (
            <label className="space-y-1 text-sm font-medium">
              <span>Temporary password</span>
              <span className="relative block">
                <input
                  className="h-10 w-full rounded-lg border border-input pr-10 pl-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  minLength={8}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Min. 8 characters"
                  required
                  type={showPassword ? "text" : "password"}
                  value={password}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:bg-secondary"
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" size={14} />
                  ) : (
                    <Eye aria-hidden="true" size={14} />
                  )}
                </button>
              </span>
            </label>
          ) : null}
          <button
            className="h-10 self-end rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
            disabled={inviting}
            type="submit"
          >
            {inviting
              ? addMode === "invite"
                ? "Sending invite..."
                : "Creating account..."
              : addMode === "invite"
                ? "Invite staff"
                : "Add staff"}
          </button>
        </div>
      </form>

      <section className="rounded-xl border border-border bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold">
              Global RBAC — Grant or revoke access for all users
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Apply a permission across every active staff and kitchen account at once.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Permission to apply globally"
              value={globalPermission}
              onChange={(event) =>
                setGlobalPermission(event.target.value as AppPermission)
              }
              className="h-9 rounded-lg border border-input bg-white px-3 text-sm"
            >
              {appPermissions.map((perm) => (
                <option key={perm} value={perm}>
                  {permissionDetails[perm].label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={applyingGlobal}
              onClick={() => applyGlobalPermission(true)}
              className="h-9 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-60"
            >
              Grant to all
            </button>
            <button
              type="button"
              disabled={applyingGlobal}
              onClick={() => applyGlobalPermission(false)}
              className="h-9 rounded-lg border border-border px-3 text-xs font-medium hover:bg-secondary disabled:opacity-60"
            >
              Revoke from non-admins
            </button>
          </div>
        </div>
      </section>

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <div className="grid grid-cols-2 gap-3 border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:grid-cols-[1fr_120px_90px_270px]">
          <span className="col-span-2 sm:col-span-1">Employee</span>
          <span className="hidden sm:block">Role</span>
          <span>Status</span>
          <span>Actions</span>
        </div>
        {profiles.map((profile) => (
          <div
            className="grid grid-cols-2 items-center gap-3 border-b border-border px-4 py-3 last:border-0 sm:grid-cols-[1fr_120px_90px_270px]"
            key={profile.id}
          >
            <button
              type="button"
              onClick={() => setSelectedProfile(profile)}
              className="group col-span-2 flex min-w-0 items-center gap-3 text-left sm:col-span-1"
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
              className="h-9 w-full rounded-lg border border-input bg-white px-2 text-sm"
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
                  {roleLabels[option]}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted-foreground">
              {profile.is_active ? "Active" : "Inactive"}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-2 text-xs font-medium hover:bg-secondary"
                onClick={() => setSelectedProfile(profile)}
                type="button"
              >
                <Eye aria-hidden="true" size={13} />
                View
              </button>
              <button
                className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-2 text-xs font-medium hover:bg-secondary"
                onClick={() => openRbacModal(profile)}
                type="button"
              >
                <Shield aria-hidden="true" size={13} />
                RBAC
              </button>
              <button
                className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-60"
                disabled={pendingId === profile.id}
                onClick={() => deactivateStaff(profile)}
                type="button"
              >
                Deactivate
              </button>
            </div>
          </div>
        ))}
        {profiles.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No active staff profiles are available. Add a new staff member above or restore an account from Archived.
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
                <dd className="font-medium">{roleLabels[selectedProfile.role]}</dd>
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

      {rbacProfile ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`RBAC permissions for ${rbacProfile.full_name}`}
        >
          <div className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold">
                  RBAC permissions — {rbacProfile.full_name}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {rbacProfile.role === "admin"
                    ? "Administrators always retain full access."
                    : "Expand a section to grant all, deselect all, or toggle individual permissions."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRbacProfile(null)}
                aria-label="Close permissions dialog"
                className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-secondary"
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>

            {rbacProfile.role !== "admin" ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-6 py-2.5">
                <span className="text-xs font-medium text-muted-foreground">
                  {draftPermissions.length} of {appPermissions.length} permissions enabled
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingRbac}
                    onClick={() =>
                      setDraftPermissions([...defaultRolePermissions[rbacProfile.role]])
                    }
                    className="rounded-lg border border-border bg-white px-2.5 py-1 text-xs font-medium hover:bg-secondary disabled:opacity-60"
                  >
                    Role defaults
                  </button>
                  <button
                    type="button"
                    disabled={savingRbac}
                    onClick={() => setDraftPermissions([...appPermissions])}
                    className="rounded-lg border border-border bg-white px-2.5 py-1 text-xs font-medium hover:bg-secondary disabled:opacity-60"
                  >
                    Grant all
                  </button>
                  <button
                    type="button"
                    disabled={savingRbac}
                    onClick={() => setDraftPermissions([])}
                    className="rounded-lg border border-border bg-white px-2.5 py-1 text-xs font-medium hover:bg-secondary disabled:opacity-60"
                  >
                    Deselect all
                  </button>
                </div>
              </div>
            ) : null}

            <div className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
              {permissionGroups.map((group) => {
                const isAdmin = rbacProfile.role === "admin";
                const isOpen = Boolean(openGroups[group.id]);
                const selectedInGroup = isAdmin
                  ? group.permissions.length
                  : group.permissions.filter((p) =>
                      draftPermissions.includes(p),
                    ).length;
                const allGroupSelected =
                  selectedInGroup === group.permissions.length;

                return (
                  <div
                    key={group.id}
                    className="overflow-hidden rounded-xl border border-border bg-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-secondary/35 px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleGroupOpen(group.id)}
                        aria-expanded={isOpen}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <ChevronDown
                          aria-hidden="true"
                          size={16}
                          className={`shrink-0 text-muted-foreground transition-transform ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold">
                            {group.title}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {group.description}
                          </span>
                        </span>
                      </button>

                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {selectedInGroup}/{group.permissions.length}
                        </span>
                        {!isAdmin ? (
                          <button
                            type="button"
                            disabled={savingRbac}
                            onClick={() =>
                              setGroupPermissions(
                                group.permissions,
                                !allGroupSelected,
                              )
                            }
                            className="rounded-lg border border-border bg-white px-2.5 py-1 text-xs font-medium hover:bg-secondary disabled:opacity-60"
                          >
                            {allGroupSelected ? "Deselect all" : "Grant all"}
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {isOpen ? (
                      <div className="divide-y divide-border border-t border-border">
                        {group.permissions.map((permission) => {
                          const checked =
                            isAdmin || draftPermissions.includes(permission);
                          const detail = permissionDetails[permission];

                          return (
                            <label
                              key={permission}
                              className="flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-secondary/30"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={isAdmin || savingRbac}
                                onChange={() => toggleDraftPermission(permission)}
                                className="mt-1 size-4 accent-primary"
                              />
                              <span>
                                <span className="block text-sm font-medium">
                                  {detail.label}
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                  {detail.description}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
              <button
                type="button"
                onClick={() => setRbacProfile(null)}
                className="h-10 rounded-lg border border-border px-4 text-sm font-medium hover:bg-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rbacProfile.role === "admin" || savingRbac}
                onClick={saveUserPermissions}
                className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
              >
                {savingRbac ? "Saving..." : "Save permissions"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
