import { TableOperations } from "@/components/staff/table-operations";
import { createClient } from "@/lib/supabase/server";
import { requireStaffRole } from "@/lib/auth/server";

export default async function StaffPage() {
  await requireStaffRole(["admin", "staff"]);
  const supabase = await createClient();
  const { data: tables, error } = await supabase
    .from("restaurant_tables")
    .select("id, table_number, public_code, status")
    .order("table_number");

  if (error) {
    throw new Error("Unable to load restaurant tables.");
  }

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-primary">Operations</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Table management
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Add tables and create a staff-authorized dining session when guests arrive.
        </p>
      </header>
      <TableOperations tables={tables ?? []} />
    </div>
  );
}
