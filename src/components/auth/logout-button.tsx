"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";
import Swal from "sweetalert2";
import { BrandWaveBars } from "@/components/system/brand-loader";
import { getLogoutFarewellAlert } from "@/lib/auth/auth-messages";
import type { AppRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/browser";
import { cn } from "@/lib/utils";

export function LogoutButton({
  className,
  fullName,
  role,
}: {
  className?: string;
  fullName?: string | null;
  role?: AppRole | null;
}) {
  const [signingOut, setSigningOut] = useState(false);

  async function logout() {
    setSigningOut(true);
    const { error } = await createClient().auth.signOut();
    if (error) {
      setSigningOut(false);
      await Swal.fire({
        icon: "error",
        title: "Wait — we couldn't close your shift",
        text: "Check your connection and try signing out again.",
        confirmButtonText: "Okay",
      });
      return;
    }

    const farewell = getLogoutFarewellAlert(fullName, role);
    await Swal.fire({
      icon: "success",
      title: farewell.title,
      text: farewell.text,
      timer: 1850,
      timerProgressBar: true,
      showConfirmButton: false,
      allowOutsideClick: false,
    });

    window.location.replace("/");
  }

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-70",
        className,
      )}
      disabled={signingOut}
      onClick={logout}
      type="button"
    >
      {signingOut ? (
        <>
          <BrandWaveBars className="h-3.5 text-primary" />
          <span>Wrapping up shift...</span>
        </>
      ) : (
        <>
          <LogOut aria-hidden="true" size={16} />
          <span>Sign out</span>
        </>
      )}
    </button>
  );
}
