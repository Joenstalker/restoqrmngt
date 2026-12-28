import "server-only";

import { redirect } from "next/navigation";
import { z } from "zod";
import {
  appPermissions,
  defaultRolePermissions,
  hasAnyPermission,
  hasPermission,
  type AppPermission,
  type AppRole,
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
});

const unauthenticatedClaimErrors = new Set([
  "AuthSessionMissingError",
  "AuthInvalidJwtError",
]);

const unauthenticatedClaimErrorCodes = new Set([
  "refresh_token_not_found",
  "refresh_token_already_used",
  "session_not_found",
  "session_expired",
  "bad_jwt",
]);

export async function getAuthenticatedSubject(): Promise<string | null> {
  const supabase = await createClient();
  const { data: claimData, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError) {
    const isUnauthenticated =
      unauthenticatedClaimErrors.has(claimsError.name) ||
      (typeof claimsError.code === "string" &&
        unauthenticatedClaimErrorCodes.has(claimsError.code));

    if (isUnauthenticated) {
      return null;
    }

    throw new Error("Unable to validate the authentication session.");
  }

  const subject = z.string().uuid().safeParse(claimData?.claims?.sub);
  return subject.success ? subject.data : null;
}

export async function getStaffProfile(): Promise<UserProfile | null> {
  const subject = await getAuthenticatedSubject();

  if (!subject) {
    return null;
  }

  const supabase = await createClient();
  const { data: profile, error } = await supabase
    .from("user_profiles")
    .select(
      "id, full_name, email, role, is_active, permissions, phone, bio, avatar_path",
    )
    .eq("id", subject)
    .maybeSingle();

  if (error) {
    throw new Error("Unable to verify the staff profile.");
  }

  const parsedProfile = profileSchema.safeParse(profile);

  if (!parsedProfile.success || !parsedProfile.data.is_active) {
    return null;
  }

  const normalizedPermissions = Array.isArray(parsedProfile.data.permissions)
    ? parsedProfile.data.permissions.filter((item): item is AppPermission =>
        permissionSet.has(item),
      )
    : [...defaultRolePermissions[parsedProfile.data.role]];

  let avatarUrl: string | null = null;
  if (parsedProfile.data.avatar_path) {
    const { data: signed } = await supabase.storage
      .from("profile-avatars")
      .createSignedUrl(parsedProfile.data.avatar_path, 3600);
    avatarUrl = signed?.signedUrl ?? null;
  }

  return {
    id: parsedProfile.data.id,
    full_name: parsedProfile.data.full_name,
    email: parsedProfile.data.email,
    role: parsedProfile.data.role,
    is_active: parsedProfile.data.is_active,
    permissions: normalizedPermissions,
    phone: parsedProfile.data.phone,
    bio: parsedProfile.data.bio,
    avatar_path: parsedProfile.data.avatar_path,
    avatar_url: avatarUrl,
  };
}

export async function requireStaffRole(
  allowedRoles: readonly AppRole[],
): Promise<UserProfile> {
  const profile = await getStaffProfile();

  if (!profile) {
    redirect("/login");
  }

  if (!allowedRoles.includes(profile.role)) {
    redirect("/unauthorized");
  }

  return profile;
}

export async function requirePermission(
  permission: AppPermission,
): Promise<UserProfile> {
  const profile = await getStaffProfile();

  if (!profile) {
    redirect("/login");
  }

  if (!hasPermission(profile, permission)) {
    redirect("/unauthorized");
  }

  return profile;
}

export async function requireAnyPermission(
  permissions: readonly AppPermission[],
): Promise<UserProfile> {
  const profile = await getStaffProfile();

  if (!profile) {
    redirect("/login");
  }

  if (!hasAnyPermission(profile, permissions)) {
    redirect("/unauthorized");
  }

  return profile;
}
