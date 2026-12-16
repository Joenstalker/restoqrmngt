"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import Swal from "sweetalert2";
import { createClient } from "@/lib/supabase/browser";
import { cn } from "@/lib/utils";

export function LogoutButton({ className }: { className?: string }) {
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
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium transition-colors hover:bg-secondary",
        className,
      )}
      onClick={logout}
      type="button"
    >
      <LogOut aria-hidden="true" size={16} />
      <span>Sign out</span>
    </button>
  );
}
