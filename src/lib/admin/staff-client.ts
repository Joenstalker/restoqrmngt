"use client";

import type { AppRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/browser";

export async function parseEdgeFunctionError(error: unknown): Promise<string> {
  const fallback =
    "Check your connection and administrator permissions, then try again.";

  if (!error || typeof error !== "object") {
    return fallback;
  }

  const typed = error as { message?: string; name?: string; context?: Response };

  if (typed.context && typeof typed.context.json === "function") {
    try {
      const payload = (await typed.context.clone().json()) as { error?: string };
      if (payload?.error) {
        return payload.error;
      }
    } catch {
      // Fall through to message inspection below.
    }
  }

  const message = typed.message ?? "";
  if (
    typed.name === "FunctionsFetchError" ||
    message.toLowerCase().includes("failed to send a request to the edge function")
  ) {
    return "Could not reach the manage-staff Edge Function. Please make sure the updated Edge Function is deployed in Supabase and try again.";
  }

  return message || fallback;
}

export async function invokeManageStaff(
  body: Record<string, string>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const supabase = createClient();
    const { error } = await supabase.functions.invoke("manage-staff", { body });
    if (error) {
      return { ok: false, error: await parseEdgeFunctionError(error) };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: await parseEdgeFunctionError(error) };
  }
}

export async function updateStaffStatusOrRole(params: {
  userId: string;
  role?: AppRole;
  isActive?: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = createClient();
  const { error: rpcError } = await supabase.rpc("admin_manage_staff_status", {
    p_target_id: params.userId,
    p_role: params.role ?? null,
    p_is_active:
      typeof params.isActive === "boolean" ? params.isActive : null,
  });

  if (!rpcError) {
    return { ok: true };
  }

  // If the new RPC migration hasn't been applied yet, fall back to the Edge Function.
  const isMissingRpc =
    rpcError.code === "PGRST202" ||
    rpcError.code === "42883" ||
    rpcError.message.toLowerCase().includes("admin_manage_staff_status");

  if (!isMissingRpc) {
    return {
      ok: false,
      error: rpcError.message || "Unable to update this staff account.",
    };
  }

  if (params.role !== undefined) {
    return invokeManageStaff({
      action: "set-role",
      userId: params.userId,
      role: params.role,
    });
  }

  if (typeof params.isActive === "boolean") {
    return invokeManageStaff({
      action: "set-active",
      userId: params.userId,
      isActive: String(params.isActive),
    });
  }

  return { ok: false, error: "No staff update was specified." };
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
