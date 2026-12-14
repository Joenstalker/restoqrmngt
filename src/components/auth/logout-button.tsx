"use client";

import { useRouter } from "next/navigation";
import Swal from "sweetalert2";
import { createClient } from "@/lib/supabase/browser";

export function LogoutButton() {
  const router = useRouter();

  async function logout() {
    const { error } = await createClient().auth.signOut();
    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to sign out",
        text: "Please try again.",
      });
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  return (
    <button
      className="rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-secondary"
      onClick={logout}
      type="button"
    >
      Sign out
    </button>
  );
}
