import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { LoginHeader } from "@/components/auth/login-header";
import { SiteFooter } from "@/components/system/site-footer";

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col bg-secondary/60">
      <main className="grid flex-1 place-items-center px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-border bg-white p-7 shadow-sm sm:p-9">
        <Link className="text-sm font-medium text-primary hover:underline" href="/">
          Restaurant digital menu
        </Link>
        <Suspense
          fallback={
            <>
              <h1 className="mt-8 text-2xl font-semibold tracking-tight">
                Staff sign in
              </h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Sign in with an account provided by the restaurant administrator.
              </p>
            </>
          }
        >
          <LoginHeader />
        </Suspense>
        <div className="mt-7">
          <LoginForm />
        </div>
      </section>
      </main>
      <SiteFooter />
    </div>
  );
}
