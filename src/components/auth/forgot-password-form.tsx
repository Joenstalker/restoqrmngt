"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import Swal from "sweetalert2";
import { z } from "zod";
import { createClient } from "@/lib/supabase/browser";

const schema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});

type FormValues = z.infer<typeof schema>;

export function ForgotPasswordForm() {
  const [submitting, setSubmitting] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  async function onSubmit({ email }: FormValues) {
    setSubmitting(true);
    const supabase = createClient();
    const redirectTo = new URL(
      "/auth/callback?next=/auth/update-password",
      window.location.origin,
    ).toString();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });
    setSubmitting(false);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to send reset email",
        text: "Please wait a moment and try again.",
      });
      return;
    }

    await Swal.fire({
      icon: "success",
      title: "Check your inbox",
      text: "If the account exists, a password reset link will be sent.",
    });
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
      <label className="block space-y-2 text-sm font-medium">
        <span>Email address</span>
        <input
          {...register("email")}
          autoComplete="email"
          className="h-11 w-full rounded-lg border border-input bg-white px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          type="email"
        />
        {errors.email ? (
          <span className="text-sm text-destructive">{errors.email.message}</span>
        ) : null}
      </label>
      <button
        className="h-11 w-full rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:opacity-60"
        disabled={submitting}
        type="submit"
      >
        {submitting ? "Sending..." : "Send reset link"}
      </button>
      <p className="text-center text-sm text-muted-foreground">
        <Link className="font-medium text-primary hover:underline" href="/login">
          Return to sign in
        </Link>
      </p>
    </form>
  );
}
