"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import Swal from "sweetalert2";
import { z } from "zod";
import { createClient } from "@/lib/supabase/browser";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginForm() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: LoginValues) {
    setSubmitting(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword(values);
    setSubmitting(false);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to sign in",
        text: "Check your email and password, then try again.",
      });
      return;
    }

    router.replace("/auth/continue");
    router.refresh();
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
      <label className="block space-y-2 text-sm font-medium">
        <span>Email address</span>
        <input
          {...register("email")}
          autoComplete="username"
          className="h-11 w-full rounded-lg border border-input bg-white px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          type="email"
        />
        {errors.email ? (
          <span className="text-sm text-destructive">{errors.email.message}</span>
        ) : null}
      </label>

      <label className="block space-y-2 text-sm font-medium">
        <span>Password</span>
        <input
          {...register("password")}
          autoComplete="current-password"
          className="h-11 w-full rounded-lg border border-input bg-white px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          type="password"
        />
        {errors.password ? (
          <span className="text-sm text-destructive">{errors.password.message}</span>
        ) : null}
      </label>

      <div className="text-right">
        <Link className="text-sm font-medium text-primary underline-offset-4 hover:underline" href="/auth/forgot-password">
          Forgot password?
        </Link>
      </div>

      <button
        className="h-11 w-full rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60"
        disabled={submitting}
        type="submit"
      >
        {submitting ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
