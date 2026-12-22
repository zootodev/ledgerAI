import { NextResponse, type NextRequest } from "next/server";
import { isDemoSession } from "@/lib/auth/demo";
import { clearLastSeenCookie } from "@/lib/auth/last-seen-cookie";
import { isSameOriginRequest } from "@/lib/security/request-origin";
import { signOut } from "@/lib/services/auth";

/** Sign out of the shared demo and land on the real sign-up page. */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return new NextResponse(null, { status: 403 });
  }

  if (!(await isDemoSession())) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url, { status: 303 });
  }

  await signOut();
  await clearLastSeenCookie();

  const url = request.nextUrl.clone();
  url.pathname = "/signup";
  url.search = "";
  return NextResponse.redirect(url, { status: 303 });
}
