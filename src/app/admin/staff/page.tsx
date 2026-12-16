import { StaffManager } from "@/components/admin/staff-manager";
import {
  appPermissions,
  defaultRolePermissions,
  type AppPermission,
} from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

const permissionSet = new Set<string>(appPermissions);

const profileSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string(),
  email: z.string().email(),
  role: z.enum(["admin", "staff", "kitchen"]),
  is_active: z.boolean(),
  permissions: z.array(z.string()).nullable().optional(),
  phone: z.string().nullable().optional().default(null),
  bio: z.string().nullable().optional().default(null),
  avatar_path: z.string().nullable().optional().default(null),
  created_at: z.string().optional(),
});

export default async function AdminStaffPage() {
  await requirePermission("manage_staff");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("user_profiles")
    .select(
      "id, full_name, email, role, is_active, permissions, phone, bio, avatar_path, created_at",
    )
    .order("created_at");

  if (error) {
    throw new Error("Unable to load staff accounts.");
  }

  const rawProfiles = z.array(profileSchema).parse(data);
  const avatarPaths = rawProfiles
    .map((item) => item.avatar_path)
    .filter((path): path is string => Boolean(path));

  const signedUrlMap = new Map<string, string>();
  if (avatarPaths.length > 0) {
    const { data: signedUrls } = await supabase.storage
      .from("profile-avatars")
      .createSignedUrls(avatarPaths, 3600);
    signedUrls?.forEach((entry) => {
      if (entry.path && entry.signedUrl) {
        signedUrlMap.set(entry.path, entry.signedUrl);
      }
    });
  }

  const profiles = rawProfiles.map((item) => ({
    ...item,
    permissions:
      item.permissions && item.permissions.length > 0
        ? item.permissions.filter((perm): perm is AppPermission =>
            permissionSet.has(perm),
          )
        : [...defaultRolePermissions[item.role]],
    avatar_url: item.avatar_path
      ? (signedUrlMap.get(item.avatar_path) ?? null)
      : null,
  }));

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-primary">Administration</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Staff &amp; RBAC management
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Invite employees, view profiles, and configure per-user or global access permissions.
        </p>
      </header>
      <StaffManager profiles={profiles} />
    </div>
  );
}
