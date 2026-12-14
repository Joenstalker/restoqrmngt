import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export default function ForgotPasswordPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-secondary/60 px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-border bg-white p-7 shadow-sm sm:p-9">
        <Link className="text-sm font-medium text-primary hover:underline" href="/login">
          Staff sign in
        </Link>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">
          Reset your password
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Enter your staff account email to receive a secure reset link.
        </p>
        <div className="mt-7">
          <ForgotPasswordForm />
        </div>
      </section>
    </main>
  );
}
