import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const roles = new Set(["admin", "staff", "kitchen"]);

function respond(
  body: Record<string, unknown>,
  status = 200,
  origin?: string,
) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "authorization, apikey, content-type, x-client-info");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Vary", "Origin");
  }

  return new Response(JSON.stringify(body), {
    status,
    headers,
  });
}

Deno.serve(async (request: Request) => {
  const configuredOrigin = Deno.env.get("APP_SITE_URL");
  const requestOrigin = request.headers.get("Origin");
  const allowedOrigin = configuredOrigin ? new URL(configuredOrigin).origin : null;

  if (!allowedOrigin || requestOrigin !== allowedOrigin) {
    return respond({ error: "Origin is not allowed." }, 403);
  }

  if (request.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": allowedOrigin,
        "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        Vary: "Origin",
      },
    });
  }

  if (request.method !== "POST") {
    return respond({ error: "Method not allowed." }, 405, allowedOrigin);
  }

  const authorization = request.headers.get("Authorization");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey =
    Deno.env.get("SUPABASE_ANON_KEY") ??
    Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!authorization?.startsWith("Bearer ")) {
    return respond({ error: "Authentication required." }, 401, allowedOrigin);
  }
  if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
    return respond({ error: "Staff management is not configured." }, 500, allowedOrigin);
  }

  const callerClient = createClient(supabaseUrl, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authorization } },
  });
  const {
    data: { user: caller },
    error: authError,
  } = await callerClient.auth.getUser();

  if (authError || !caller) {
    return respond({ error: "Authentication required." }, 401, allowedOrigin);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: callerProfile, error: profileError } = await adminClient
    .from("user_profiles")
    .select("role, is_active")
    .eq("id", caller.id)
    .maybeSingle();

  if (profileError) {
    return respond({ error: "Unable to verify administrator access." }, 500, allowedOrigin);
  }
  if (!callerProfile || callerProfile.role !== "admin" || !callerProfile.is_active) {
    return respond({ error: "Administrator permission required." }, 403, allowedOrigin);
  }

  let payload: Record<string, unknown>;
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return respond({ error: "Invalid request body." }, 400, allowedOrigin);
    }
    payload = body as Record<string, unknown>;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return respond({ error: "Invalid request body." }, 400, allowedOrigin);
    }
    throw error;
  }

  if (payload.action === "invite") {
    const fullName =
      typeof payload.fullName === "string" ? payload.fullName.trim() : "";
    const email = typeof payload.email === "string" ? payload.email.trim() : "";
    const role = typeof payload.role === "string" ? payload.role : "";

    if (
      fullName.length < 2 ||
      fullName.length > 100 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !roles.has(role)
    ) {
      return respond({ error: "Enter a valid name, email, and staff role." }, 400, allowedOrigin);
    }

    const redirectTo = new URL(
      "/auth/callback?next=/auth/update-password",
      allowedOrigin,
    ).toString();
    const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
      data: { full_name: fullName },
      redirectTo,
    });

    if (error || !data.user) {
      return respond({ error: "Unable to invite this employee." }, 400, allowedOrigin);
    }

    const { error: insertError } = await adminClient.from("user_profiles").insert({
      id: data.user.id,
      full_name: fullName,
      email: data.user.email ?? email,
      role,
      is_active: true,
    });

    if (insertError) {
      const { error: cleanupError } = await adminClient.auth.admin.deleteUser(
        data.user.id,
      );
      if (cleanupError) {
        console.error("Could not remove an invited account after profile creation failed.");
      }
      return respond({ error: "Unable to create the employee profile." }, 500, allowedOrigin);
    }

    return respond({ id: data.user.id }, 201, allowedOrigin);
  }

  const userId =
    typeof payload.userId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      payload.userId,
    )
      ? payload.userId
      : null;

  if (!userId) {
    return respond({ error: "A valid employee account is required." }, 400, allowedOrigin);
  }

  const update: { p_role?: string; p_is_active?: boolean } = {};
  if (payload.action === "set-role") {
    if (typeof payload.role !== "string" || !roles.has(payload.role)) {
      return respond({ error: "Select a valid staff role." }, 400, allowedOrigin);
    }
    update.p_role = payload.role;
  } else if (payload.action === "set-active") {
    if (payload.isActive !== "true" && payload.isActive !== "false") {
      return respond({ error: "Select a valid account status." }, 400, allowedOrigin);
    }
    update.p_is_active = payload.isActive === "true";
  } else {
    return respond({ error: "Unsupported staff-management action." }, 400, allowedOrigin);
  }

  const { error: updateError } = await adminClient.rpc(
    "admin_update_user_profile",
    {
      p_actor_id: caller.id,
      p_target_id: userId,
      ...update,
    },
  );

  if (updateError) {
    const status = updateError.code === "42501" ? 403 : 400;
    return respond({ error: "Unable to update this employee account." }, status, allowedOrigin);
  }

  return respond({ updated: true }, 200, allowedOrigin);
});
