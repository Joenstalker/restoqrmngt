import Link from "next/link";

export default function UnauthorizedPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-secondary/60 px-4 py-10">
      <section className="w-full max-w-lg rounded-2xl border border-border bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Access restricted
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">
          This account cannot open that page.
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Contact the restaurant administrator if you believe your access is incorrect.
        </p>
        <Link
          className="mt-7 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
          href="/login"
        >
          Return to sign in
        </Link>
      </section>
    </main>
  );
}
