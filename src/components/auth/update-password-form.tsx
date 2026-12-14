"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import Swal from "sweetalert2";
import { z } from "zod";
import { createClient } from "@/lib/supabase/browser";

const schema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters."),
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

type FormValues = z.infer<typeof schema>;

export function UpdatePasswordForm() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  async function onSubmit({ password }: FormValues) {
    setSubmitting(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    setSubmitting(false);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to update password",
        text: "The reset link may have expired. Request a new one and try again.",
      });
      return;
    }

    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      await Swal.fire({
        icon: "error",
        title: "Password updated",
        text: "Your password changed, but this session could not be signed out. Close this page and sign in again.",
      });
    } else {
      await Swal.fire({
        icon: "success",
        title: "Password updated",
        text: "Sign in with your new password.",
      });
    }
    router.replace("/login");
    router.refresh();
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
      <label className="block space-y-2 text-sm font-medium">
        <span>New password</span>
        <input
          {...register("password")}
          autoComplete="new-password"
          className="h-11 w-full rounded-lg border border-input bg-white px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          type="password"
        />
        {errors.password ? (
          <span className="text-sm text-destructive">{errors.password.message}</span>
        ) : null}
      </label>
      <label className="block space-y-2 text-sm font-medium">
        <span>Confirm new password</span>
        <input
          {...register("confirmPassword")}
          autoComplete="new-password"
          className="h-11 w-full rounded-lg border border-input bg-white px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          type="password"
        />
        {errors.confirmPassword ? (
          <span className="text-sm text-destructive">
            {errors.confirmPassword.message}
          </span>
        ) : null}
      </label>
      <button
        className="h-11 w-full rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:opacity-60"
        disabled={submitting}
        type="submit"
      >
        {submitting ? "Updating..." : "Update password"}
      </button>
    </form>
  );
}
