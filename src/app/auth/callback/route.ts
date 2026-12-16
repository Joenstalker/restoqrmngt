import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSafeLocalRedirect } from "@/lib/auth/safe-local-redirect";

const allowedOtpTypes = new Set<EmailOtpType>([
  "invite",
  "recovery",
  "email",
  "signup",
  "magiclink",
  "email_change",
]);

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  const nextPath = request.nextUrl.searchParams.get("next");

  const redirectUrl =
    getSafeLocalRedirect(nextPath, request.url) ??
    new URL("/auth/continue", request.url);

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      return NextResponse.redirect(new URL("/unauthorized", request.url));
    }

    return NextResponse.redirect(redirectUrl);
  }

  if (tokenHash && type && allowedOtpTypes.has(type as EmailOtpType)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as EmailOtpType,
    });

    if (error) {
      return NextResponse.redirect(new URL("/unauthorized", request.url));
    }

    return NextResponse.redirect(redirectUrl);
  }

  return NextResponse.redirect(new URL("/unauthorized", request.url));
}
