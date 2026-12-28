import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const authTokenCookiePattern = /^sb-.+-auth-token(?:\.\d+)?$/;

const deadSessionErrorCodes = new Set([
  "refresh_token_not_found",
  "session_not_found",
  "session_expired",
  "bad_jwt",
]);

function isAuthTokenCookie(name: string): boolean {
  return authTokenCookiePattern.test(name);
}

function clearDeadAuthCookies(
  request: NextRequest,
  response: NextResponse,
): NextResponse {
  const authCookies = request.cookies
    .getAll()
    .filter(({ name }) => isAuthTokenCookie(name));

  if (authCookies.length === 0) {
    return response;
  }

  authCookies.forEach(({ name }) => {
    request.cookies.delete(name);
  });

  const nextResponse = NextResponse.next({ request });
  response.headers.forEach((value, key) => {
    const lowerKey = key.toLowerCase();
    if (lowerKey !== "set-cookie" && !lowerKey.startsWith("x-middleware-")) {
      nextResponse.headers.set(key, value);
    }
  });
  response.cookies.getAll().forEach((cookie) => {
    nextResponse.cookies.set(cookie);
  });
  authCookies.forEach(({ name }) => {
    nextResponse.cookies.set(name, "", {
      path: "/",
      maxAge: 0,
    });
  });

  return nextResponse;
}

export async function proxy(request: NextRequest) {
  const hasAuthCookie = request.cookies
    .getAll()
    .some(({ name }) => isAuthTokenCookie(name));

  if (!hasAuthCookie) {
    return NextResponse.next({ request });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error("Supabase public environment variables are not configured.");
  }

  let supabaseResponse = NextResponse.next({ request });
  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });

        Object.entries(headers).forEach(([name, value]) => {
          supabaseResponse.headers.set(name, value);
        });
      },
    },
  });

  try {
    const { error } = await supabase.auth.getClaims();
    if (
      error &&
      (error.name === "AuthInvalidJwtError" ||
        (typeof error.code === "string" && deadSessionErrorCodes.has(error.code)))
    ) {
      supabaseResponse = clearDeadAuthCookies(request, supabaseResponse);
    }
  } catch (error) {
    console.warn(
      "[proxy] auth claim refresh failed:",
      error instanceof Error ? error.message : error,
    );
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/",
    "/menu/:path*",
    "/admin/:path*",
    "/staff/:path*",
    "/kitchen/:path*",
    "/account/:path*",
    "/table/:path*",
    "/auth/:path*",
  ],
};
