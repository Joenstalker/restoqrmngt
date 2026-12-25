import "server-only";

import { z } from "zod";
import {
  appPermissions,
  defaultRolePermissions,
  type AppPermission,
  type UserProfile,
} from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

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
  deactivated_at: z.string().nullable().optional().default(null),
});

export type AdminStaffProfile = UserProfile & {
  created_at?: string;
  deactivated_at: string | null;
};

export type StaffDirectoryData = {
  activeProfiles: AdminStaffProfile[];
  archivedProfiles: AdminStaffProfile[];
};

export async function loadStaffDirectory(): Promise<StaffDirectoryData> {
  const supabase = await createClient();

  let { data, error } = await supabase
    .from("user_profiles")
    .select(
      "id, full_name, email, role, is_active, permissions, phone, bio, avatar_path, created_at, deactivated_at",
    )
    .order("created_at");

  // Gracefully support environments where the deactivated_at migration has not been pushed yet.
  if (
    error &&
    (error.code === "42703" ||
      error.code === "PGRST204" ||
      error.message?.includes("deactivated_at"))
  ) {
    const fallback = await supabase
      .from("user_profiles")
      .select(
        "id, full_name, email, role, is_active, permissions, phone, bio, avatar_path, created_at",
      )
      .order("created_at");
    data = fallback.data?.map((row) => ({ ...row, deactivated_at: null })) ?? null;
    error = fallback.error;
  }

  if (error || !data) {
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

  const profiles: AdminStaffProfile[] = rawProfiles.map((item) => ({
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
    deactivated_at: item.deactivated_at ?? null,
  }));

  return {
    activeProfiles: profiles.filter((profile) => profile.is_active),
    archivedProfiles: profiles.filter((profile) => !profile.is_active),
  };
}
