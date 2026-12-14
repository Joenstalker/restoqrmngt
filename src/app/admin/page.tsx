import { StaffManager } from "@/components/admin/staff-manager";
import { requireStaffRole } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

const profileSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string(),
  email: z.string().email(),
  role: z.enum(["admin", "staff", "kitchen"]),
  is_active: z.boolean(),
});

export default async function AdminPage() {
  await requireStaffRole(["admin"]);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("user_profiles")
    .select("id, full_name, email, role, is_active")
    .order("created_at");

  if (error) {
    throw new Error("Unable to load staff accounts.");
  }

  const profiles = z.array(profileSchema).parse(data);

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-primary">Administration</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Staff and role management
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Only administrators can invite employees or change their access.
        </p>
      </header>
      <StaffManager profiles={profiles} />
    </div>
  );
}
