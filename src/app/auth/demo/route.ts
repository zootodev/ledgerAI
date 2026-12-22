import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServer } from "@/lib/auth/supabase";
import { clearLastSeenCookie } from "@/lib/auth/last-seen-cookie";
import {
  DEMO_LOGIN_PASSWORD_ENV,
  getConfiguredDemoEmail,
  isDemoModeEnabled,
} from "@/lib/auth/demo";
import { getCurrentUser } from "@/lib/auth/server";
import {
  consumeConfiguredLimit,
  getRequestClientIp,
} from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/request-origin";

function redirectToHome(request: NextRequest, reason: string) {
  const url = request.nextUrl.clone();
  url.pathname = "/";
  url.search = "";
  url.searchParams.set("demo", reason);
  return NextResponse.redirect(url, { status: 303 });
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return redirectToHome(request, "unavailable");
  }

  if (!isDemoModeEnabled()) {
    return redirectToHome(request, "unavailable");
  }

  const currentUser = await getCurrentUser();
  if (currentUser) {
    const url = request.nextUrl.clone();
    url.pathname = "/overview";
    url.search = "";
    return NextResponse.redirect(url, { status: 303 });
  }

  const ip = await getRequestClientIp();
  const [byIp, byGlobal] = await Promise.all([
    consumeConfiguredLimit("demo:enter:ip", ip),
    consumeConfiguredLimit("demo:enter:global", "global"),
  ]);
  if (!byIp.ok || !byGlobal.ok) {
    return redirectToHome(request, "rate_limited");
  }

  const password = process.env[DEMO_LOGIN_PASSWORD_ENV];
  if (!password) {
    return redirectToHome(request, "unavailable");
  }

  const supabase = await getSupabaseServer();
  if (!supabase) {
    return redirectToHome(request, "unavailable");
  }

  const email = getConfiguredDemoEmail();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    const status = (error as { status?: number }).status;
    const message = error.message?.toLowerCase() ?? "";
    if (status === 429 || message.includes("rate limit")) {
      return redirectToHome(request, "rate_limited");
    }
    return redirectToHome(request, "unavailable");
  }

  await clearLastSeenCookie();

  const url = request.nextUrl.clone();
  url.pathname = "/overview";
  url.search = "";
  return NextResponse.redirect(url, { status: 303 });
}
