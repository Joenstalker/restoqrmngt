import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedSubject } from "@/lib/auth/server";

type ActiveTableSession = {
  id: string;
  tableNumber: string;
};

export const instant = false;

async function getActiveTableSessions(): Promise<ActiveTableSession[] | null> {
  const subject = await getAuthenticatedSubject();
  if (!subject) {
    return null;
  }

  const supabase = await createClient();
  const { data: memberships, error: membershipError } = await supabase
    .from("dining_session_members")
    .select("session_id")
    .eq("auth_user_id", subject)
    .is("revoked_at", null);

  if (membershipError) {
    throw new Error("Unable to load your dining sessions.");
  }

  const sessions = await Promise.all(
    (memberships ?? []).map(async (membership) => {
      const { data: session, error: sessionError } = await supabase
        .from("dining_sessions")
        .select("id, table_id")
        .eq("id", membership.session_id)
        .eq("status", "active")
        .maybeSingle();

      if (sessionError) {
        throw new Error("Unable to load your dining session.");
      }
      if (!session) {
        return null;
      }

      const { data: table, error: tableError } = await supabase
        .from("restaurant_tables")
        .select("table_number")
        .eq("id", session.table_id)
        .maybeSingle();

      if (tableError) {
        throw new Error("Unable to load your table details.");
      }
      if (!table) {
        return null;
      }

      return { id: session.id, tableNumber: table.table_number };
    }),
  );

  return sessions.filter((session): session is ActiveTableSession => session !== null);
}

export default async function CustomerTablePage() {
  const sessions = await getActiveTableSessions();

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-5 py-12 sm:px-8">
      <a className="text-sm font-medium text-primary hover:underline" href="/menu">
        Restaurant digital menu
      </a>
      <h1 className="mt-8 text-3xl font-semibold tracking-tight">
        Your dining sessions
      </h1>
      {sessions === null ? (
        <p className="mt-3 rounded-xl border border-border bg-white p-5 text-sm leading-6 text-muted-foreground">
          Scan the session QR provided by restaurant staff to securely join your
          table. Table numbers alone do not grant access.
        </p>
      ) : sessions.length === 0 ? (
        <p className="mt-3 rounded-xl border border-border bg-white p-5 text-sm leading-6 text-muted-foreground">
          No active dining sessions are linked to this device. Ask staff for a
          current session QR code.
        </p>
      ) : (
        <div className="mt-5 space-y-3">
          {sessions.map((session) => (
            <section
              className="rounded-xl border border-border bg-white p-5"
              key={session.id}
            >
              <p className="text-lg font-semibold">Table {session.tableNumber}</p>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                This device is authorized for the active dining session. Other
                devices can join by scanning the same staff-issued session QR.
              </p>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
