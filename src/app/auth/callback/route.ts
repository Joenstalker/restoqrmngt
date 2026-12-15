import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSafeLocalRedirect } from "@/lib/auth/safe-local-redirect";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const nextPath = request.nextUrl.searchParams.get("next");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      return NextResponse.redirect(new URL("/unauthorized", request.url));
    }

    const redirectUrl =
      getSafeLocalRedirect(nextPath, request.url) ??
      new URL("/auth/continue", request.url);

    return NextResponse.redirect(redirectUrl);
  }

  return NextResponse.redirect(new URL("/unauthorized", request.url));
}
