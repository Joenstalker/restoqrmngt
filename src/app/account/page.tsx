import { AccountProfileForm } from "@/components/auth/account-profile-form";
import { appRoles } from "@/lib/auth/roles";
import { requireStaffRole } from "@/lib/auth/server";

export default async function AccountPage() {
  const profile = await requireStaffRole(appRoles);

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-primary">Personal account</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Profile &amp; account settings
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Update your name, contact details, bio, and profile picture. Your role
          and account status are managed by an administrator.
        </p>
      </header>
      <AccountProfileForm profile={profile} />
    </div>
  );
}
