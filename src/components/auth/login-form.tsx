"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import Swal from "sweetalert2";
import { z } from "zod";
import { BrandWaveBars } from "@/components/system/brand-loader";
import {
  getLoginErrorAlert,
  getLoginWelcomeAlert,
} from "@/lib/auth/auth-messages";
import type { AppRole } from "@/lib/auth/roles";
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
    const { data, error } = await supabase.auth.signInWithPassword(values);

    if (error || !data.user) {
      setSubmitting(false);
      const alertContent = getLoginErrorAlert(error?.message);
      await Swal.fire({
        icon: "error",
        title: alertContent.title,
        text: alertContent.text,
        confirmButtonText: "Try again",
      });
      return;
    }

    let fullName: string | null = null;
    let role: AppRole | null = null;
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("full_name, role")
      .eq("id", data.user.id)
      .maybeSingle();

    if (profile) {
      fullName = profile.full_name;
      role = profile.role as AppRole;
    }

    const welcome = getLoginWelcomeAlert(fullName, role);
    await Swal.fire({
      icon: "success",
      title: welcome.title,
      text: welcome.text,
      timer: 1850,
      timerProgressBar: true,
      showConfirmButton: false,
      allowOutsideClick: false,
    });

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
        className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-lg bg-primary px-4 font-medium text-primary-foreground transition-transform active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-80"
        disabled={submitting}
        type="submit"
      >
        {submitting ? (
          <>
            <BrandWaveBars className="h-3.5 text-amber-300" />
            <span>Opening the doors...</span>
          </>
        ) : (
          "Sign in"
        )}
      </button>
    </form>
  );
}
