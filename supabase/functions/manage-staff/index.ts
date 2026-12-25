import { withSupabase } from "npm:@supabase/server@1";

const roles = new Set(["admin", "staff", "kitchen"]);
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const defaultAllowedOrigins = new Set([
  "https://tablebitemc.vercel.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

function resolveSiteOrigin(request: Request): string | null {
  const configuredOrigin = Deno.env.get("APP_SITE_URL")?.trim();
  if (configuredOrigin) {
    try {
      return new URL(configuredOrigin).origin;
    } catch {
      // Fall back to known allowed origins if APP_SITE_URL is malformed.
    }
  }

  const requestOrigin = request.headers.get("Origin");
  if (requestOrigin && defaultAllowedOrigins.has(requestOrigin)) {
    return requestOrigin;
  }

  return null;
}

function mapAuthCreateError(message: string | undefined, mode: "invite" | "create"): string {
  const normalized = (message ?? "").toLowerCase();
  if (normalized.includes("already") && normalized.includes("registered")) {
    return "An account with this email already exists. Check Archived staff or use a different email.";
  }
  if (normalized.includes("rate limit") || normalized.includes("too many")) {
    return mode === "invite"
      ? "Email invite rate limit reached. Switch to \"Set password\" to add this staff account immediately."
      : "Too many requests right now. Please wait a moment and try again.";
  }
  if (normalized.includes("password")) {
    return "Password does not meet the minimum requirements (at least 8 characters).";
  }
  return message || (mode === "invite"
    ? "Unable to invite this employee."
    : "Unable to create this employee account.");
}

const handler = {
  fetch: withSupabase({ auth: "user" }, async (request, ctx) => {
    if (request.method !== "POST") {
      return Response.json({ error: "Method not allowed." }, { status: 405 });
    }

    const callerId = ctx.userClaims.id;
    const adminClient = ctx.supabaseAdmin;

    const { data: callerProfile, error: profileError } = await adminClient
      .from("user_profiles")
      .select("full_name, role, is_active")
      .eq("id", callerId)
      .maybeSingle();

    if (profileError) {
      return Response.json(
        { error: "Unable to verify administrator access." },
        { status: 500 },
      );
    }

    if (
      !callerProfile ||
      callerProfile.role !== "admin" ||
      !callerProfile.is_active
    ) {
      return Response.json(
        { error: "Administrator permission required." },
        { status: 403 },
      );
    }

    let payload: Record<string, unknown>;
    try {
      const body: unknown = await request.json();
      if (typeof body !== "object" || body === null || Array.isArray(body)) {
        return Response.json({ error: "Invalid request body." }, { status: 400 });
      }
      payload = body as Record<string, unknown>;
    } catch (error) {
      if (error instanceof SyntaxError) {
        return Response.json({ error: "Invalid request body." }, { status: 400 });
      }
      throw error;
    }

    if (payload.action === "invite" || payload.action === "create") {
      const mode = payload.action;
      const fullName =
        typeof payload.fullName === "string" ? payload.fullName.trim() : "";
      const email =
        typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
      const role = typeof payload.role === "string" ? payload.role : "";
      const password =
        typeof payload.password === "string" ? payload.password : "";

      if (
        fullName.length < 2 ||
        fullName.length > 100 ||
        !emailPattern.test(email) ||
        !roles.has(role)
      ) {
        return Response.json(
          { error: "Enter a valid name, email, and staff role." },
          { status: 400 },
        );
      }

      if (mode === "create" && password.length < 8) {
        return Response.json(
          { error: "Temporary password must be at least 8 characters." },
          { status: 400 },
        );
      }

      let createdUserId: string;
      let createdEmail = email;

      if (mode === "invite") {
        const siteOrigin = resolveSiteOrigin(request);
        const redirectTo = siteOrigin
          ? new URL(
              "/auth/callback?next=/auth/update-password",
              siteOrigin,
            ).toString()
          : undefined;

        const { data, error } = await adminClient.auth.admin.inviteUserByEmail(
          email,
          {
            data: { full_name: fullName },
            ...(redirectTo ? { redirectTo } : {}),
          },
        );

        if (error || !data.user) {
          return Response.json(
            { error: mapAuthCreateError(error?.message, "invite") },
            { status: 400 },
          );
        }

        createdUserId = data.user.id;
        createdEmail = data.user.email ?? email;
      } else {
        const { data, error } = await adminClient.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: fullName },
        });

        if (error || !data.user) {
          return Response.json(
            { error: mapAuthCreateError(error?.message, "create") },
            { status: 400 },
          );
        }

        createdUserId = data.user.id;
        createdEmail = data.user.email ?? email;
      }

      const { error: insertError } = await adminClient
        .from("user_profiles")
        .insert({
          id: createdUserId,
          full_name: fullName,
          email: createdEmail,
          role,
          is_active: true,
        });

      if (insertError) {
        const { error: cleanupError } =
          await adminClient.auth.admin.deleteUser(createdUserId);
        if (cleanupError) {
          console.error(
            "Could not remove a newly created account after profile creation failed.",
          );
        }
        return Response.json(
          { error: insertError.message || "Unable to create the employee profile." },
          { status: 500 },
        );
      }

      await adminClient.from("audit_events").insert({
        actor_user_id: callerId,
        actor_name: callerProfile.full_name || "Admin",
        action: mode === "invite" ? "staff.invited" : "staff.created",
        entity_type: "user_profile",
        entity_id: createdUserId,
        details: `${mode === "invite" ? "Invited" : "Created"} ${role} account for ${fullName} (${createdEmail})`,
      });

      return Response.json({ id: createdUserId }, { status: 201 });
    }

    const userId =
      typeof payload.userId === "string" && uuidPattern.test(payload.userId)
        ? payload.userId
        : null;

    if (!userId) {
      return Response.json(
        { error: "A valid employee account is required." },
        { status: 400 },
      );
    }

    if (payload.action === "delete") {
      if (userId === callerId) {
        return Response.json(
          { error: "You cannot permanently delete your own account." },
          { status: 403 },
        );
      }

      const { data: targetProfile, error: targetError } = await adminClient
        .from("user_profiles")
        .select("id, full_name, email, role, is_active, avatar_path")
        .eq("id", userId)
        .maybeSingle();

      if (targetError) {
        return Response.json(
          { error: "Unable to load the target staff account." },
          { status: 500 },
        );
      }

      if (!targetProfile) {
        return Response.json(
          { error: "Staff account not found." },
          { status: 404 },
        );
      }

      if (targetProfile.is_active) {
        return Response.json(
          { error: "Deactivate this staff account before permanently deleting it." },
          { status: 400 },
        );
      }

      if (targetProfile.avatar_path) {
        const { error: avatarError } = await adminClient.storage
          .from("profile-avatars")
          .remove([targetProfile.avatar_path]);
        if (avatarError) {
          console.error("Could not remove deleted staff avatar:", avatarError.message);
        }
      }

      const { error: deleteAuthError } =
        await adminClient.auth.admin.deleteUser(userId);

      if (deleteAuthError) {
        const normalized = deleteAuthError.message.toLowerCase();
        if (normalized.includes("not found") || normalized.includes("user_not_found")) {
          const { error: profileDeleteError } = await adminClient
            .from("user_profiles")
            .delete()
            .eq("id", userId);
          if (profileDeleteError) {
            return Response.json(
              {
                error:
                  profileDeleteError.message ||
                  "Unable to permanently delete this staff profile.",
              },
              { status: 500 },
            );
          }
        } else {
          return Response.json(
            {
              error:
                deleteAuthError.message ||
                "Unable to permanently delete this staff account. Ensure database archive migrations are applied.",
            },
            { status: 500 },
          );
        }
      }

      await adminClient.from("audit_events").insert({
        actor_user_id: callerId,
        actor_name: callerProfile.full_name || "Admin",
        action: "staff.permanently_deleted",
        entity_type: "user_profile",
        entity_id: userId,
        details: `Permanently deleted archived ${targetProfile.role} account for ${targetProfile.full_name} (${targetProfile.email})`,
      });

      return Response.json({ deleted: true }, { status: 200 });
    }

    const update: { p_role?: string; p_is_active?: boolean } = {};
    if (payload.action === "set-role") {
      if (typeof payload.role !== "string" || !roles.has(payload.role)) {
        return Response.json(
          { error: "Select a valid staff role." },
          { status: 400 },
        );
      }
      update.p_role = payload.role;
    } else if (payload.action === "set-active") {
      if (payload.isActive !== "true" && payload.isActive !== "false") {
        return Response.json(
          { error: "Select a valid account status." },
          { status: 400 },
        );
      }
      update.p_is_active = payload.isActive === "true";
    } else {
      return Response.json(
        { error: "Unsupported staff-management action." },
        { status: 400 },
      );
    }

    const { error: updateError } = await adminClient.rpc(
      "admin_update_user_profile",
      {
        p_actor_id: callerId,
        p_target_id: userId,
        ...update,
      },
    );

    if (updateError) {
      const status = updateError.code === "42501" ? 403 : 400;
      return Response.json(
        { error: updateError.message || "Unable to update this employee account." },
        { status },
      );
    }

    return Response.json({ updated: true }, { status: 200 });
  }),
};

export default handler;
