import "server-only";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { AppRole, UserProfile } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

const profileSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string(),
  email: z.string().email(),
  role: z.enum(["admin", "staff", "kitchen"]),
  is_active: z.boolean(),
});

const unauthenticatedClaimErrors = new Set([
  "AuthSessionMissingError",
  "AuthInvalidJwtError",
]);

export async function getAuthenticatedSubject(): Promise<string | null> {
  const supabase = await createClient();
  const { data: claimData, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError && !unauthenticatedClaimErrors.has(claimsError.name)) {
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
    .select("id, full_name, email, role, is_active")
    .eq("id", subject)
    .maybeSingle();

  if (error) {
    throw new Error("Unable to verify the staff profile.");
  }

  const parsedProfile = profileSchema.safeParse(profile);

  if (!parsedProfile.success || !parsedProfile.data.is_active) {
    return null;
  }

  return parsedProfile.data;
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
