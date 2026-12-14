"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Swal from "sweetalert2";
import { z } from "zod";
import { createClient } from "@/lib/supabase/browser";

const tokenSchema = z.string().regex(/^[0-9a-f]{64}$/);

export function JoinSession() {
  const router = useRouter();
  const [message, setMessage] = useState("Verifying your dining session...");
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    if (tokenRef.current === null) {
      tokenRef.current = window.location.hash.slice(1);
      window.history.replaceState(null, "", "/table/join");
    }
    const token = tokenRef.current;

    async function showFailure(message: string) {
      if (!active) {
        return;
      }
      setMessage(message);
      await Swal.fire({
        icon: "error",
        title: "Unable to join dining session",
        text: message,
      });
    }

    async function join() {
      const parsedToken = tokenSchema.safeParse(token);
      if (!parsedToken.success) {
        await showFailure("This QR code does not contain a valid session credential.");
        return;
      }

      const supabase = createClient();
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError) {
        await showFailure("Your guest session could not be verified. Please scan the QR again.");
        return;
      }

      if (session && !session.user.is_anonymous) {
        await showFailure("Sign out of the staff account before using a customer session QR.");
        return;
      }

      if (!session) {
        const { error: signInError } = await supabase.auth.signInAnonymously();
        if (signInError) {
          await showFailure("Guest access is unavailable. Ask staff for assistance.");
          return;
        }
      }

      const { error: joinError } = await supabase.rpc("join_dining_session", {
        p_join_token: parsedToken.data,
      });

      if (joinError) {
        await showFailure("This session QR is invalid, expired, or no longer active.");
        return;
      }

      if (active) {
        router.replace("/table");
        router.refresh();
      }
    }

    join().catch(async () => {
      await Swal.fire({
        icon: "error",
        title: "Connection problem",
        text: "The session could not be reached. Check your connection and try again.",
      });
      if (active) {
        setMessage("The session could not be reached. Check your connection and try again.");
      }
    });

    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="grid min-h-screen place-items-center bg-secondary/60 px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-border bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary">
          Staff-authorized access
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">
          Joining your table
        </h1>
        <p aria-live="polite" className="mt-3 text-sm leading-6 text-muted-foreground">
          {message}
        </p>
        <a
          className="mt-6 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
          href="/menu"
        >
          Return to the public menu
        </a>
      </section>
    </main>
  );
}
