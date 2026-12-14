import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

function isSafeLocalPath(value: string | null): value is string {
  return Boolean(value && value.startsWith("/") && !value.startsWith("//"));
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const nextPath = request.nextUrl.searchParams.get("next");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      return NextResponse.redirect(new URL("/unauthorized", request.url));
    }

    return NextResponse.redirect(
      new URL(
        isSafeLocalPath(nextPath) ? nextPath : "/auth/continue",
        request.url,
      ),
    );
  }

  return NextResponse.redirect(new URL("/unauthorized", request.url));
}
