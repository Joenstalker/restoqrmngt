import { UpdatePasswordForm } from "@/components/auth/update-password-form";

export default function UpdatePasswordPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-secondary/60 px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-border bg-white p-7 shadow-sm sm:p-9">
        <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Use at least 8 characters for your staff account.
        </p>
        <div className="mt-7">
          <UpdatePasswordForm />
        </div>
      </section>
    </main>
  );
}
