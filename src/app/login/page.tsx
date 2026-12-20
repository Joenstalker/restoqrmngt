import { UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { LoginHeader } from "@/components/auth/login-header";
import { SiteFooter } from "@/components/system/site-footer";
import { getRestaurantSettings } from "@/lib/menu/queries";

async function LoginShell() {
  const settings = await getRestaurantSettings();

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6]">
      <main className="grid flex-1 place-items-center px-4 py-10">
        <section className="w-full max-w-md rounded-3xl border border-[#EAE6DF] bg-white p-7 shadow-[0_8px_30px_-24px_rgba(28,25,23,0.22)] sm:p-9">
          <Link
            className="inline-flex items-center gap-3 text-sm font-semibold text-[#1C1917] transition-opacity hover:opacity-80"
            href="/"
          >
            <span
              className={`grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl ${
                settings.logo_url
                  ? "border border-[#EAE6DF] bg-white p-1"
                  : "bg-[#1C1917] text-white"
              }`}
            >
              {settings.logo_url ? (
                <img
                  src={settings.logo_url}
                  alt={settings.restaurant_name}
                  className="size-full object-contain"
                />
              ) : (
                <UtensilsCrossed aria-hidden="true" size={17} />
              )}
            </span>
            <span>
              <span className="block leading-tight">{settings.restaurant_name}</span>
              <span className="block text-[11px] font-medium text-[#57534E]">
                Back to digital menu
              </span>
            </span>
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
      <SiteFooter restaurantName={settings.restaurant_name} />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF9F6]" />}>
      <LoginShell />
    </Suspense>
  );
}
