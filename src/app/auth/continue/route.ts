import { NextResponse, type NextRequest } from "next/server";
import { getStaffProfile } from "@/lib/auth/server";
import { getHomeForProfile } from "@/lib/auth/roles";

export async function GET(request: NextRequest) {
  const profile = await getStaffProfile();

  if (!profile) {
    return NextResponse.redirect(new URL("/unauthorized", request.url));
  }

  return NextResponse.redirect(new URL(getHomeForProfile(profile), request.url));
}
