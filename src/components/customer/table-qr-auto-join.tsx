"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import Swal from "sweetalert2";
import { z } from "zod";
import { createClient } from "@/lib/supabase/browser";

const uuidSchema = z.string().uuid();

export function TableQrAutoJoin({
  tablePublicCode,
}: {
  tablePublicCode: string | null;
}) {
  const router = useRouter();
  const attemptedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!tablePublicCode || attemptedRef.current === tablePublicCode) {
      return;
    }

    const parsed = uuidSchema.safeParse(tablePublicCode);
    if (!parsed.success) {
      return;
    }

    attemptedRef.current = tablePublicCode;
    let active = true;

    async function autoJoin() {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session && !session.user.is_anonymous) {
        const result = await Swal.fire({
          icon: "info",
          title: "Staff account active",
          text: "You are currently signed in as staff on this browser. Switch to a guest session to test table ordering?",
          showCancelButton: true,
          confirmButtonText: "Switch to guest",
          cancelButtonText: "Keep staff session",
        });
        if (!result.isConfirmed || !active) {
          return;
        }
        await supabase.auth.signOut();
      }

      const {
        data: { session: currentSession },
      } = await supabase.auth.getSession();

      if (!currentSession) {
        const { error: anonError } = await supabase.auth.signInAnonymously();
        if (anonError) {
          await Swal.fire({
            icon: "error",
            title: "Unable to start table session",
            text: "Guest sign-in is unavailable. Please ask restaurant staff.",
          });
          return;
        }
      }

      const { error } = await supabase.rpc("join_or_start_table_session", {
        p_public_code: parsed.data,
      });

      if (!active) {
        return;
      }

      if (error) {
        await Swal.fire({
          icon: "error",
          title: "Table unavailable",
          text: error.message || "Please ask restaurant staff for assistance.",
        });
        return;
      }

      router.replace("/menu");
      router.refresh();
    }

    void autoJoin();

    return () => {
      active = false;
    };
  }, [tablePublicCode, router]);

  return null;
}
