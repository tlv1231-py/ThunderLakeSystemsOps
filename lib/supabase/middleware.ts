import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { ADMIN_EMAIL } from "@/lib/constants";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  const isAuthRoute     = pathname.startsWith("/auth");
  const isStrategyRoute = pathname.startsWith("/strategy");
  const isPortalRoute   = pathname.startsWith("/portal");

  const isAdminRoute =
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/clients") ||
    pathname.startsWith("/projects") ||
    pathname.startsWith("/time") ||
    pathname.startsWith("/expenses") ||
    pathname.startsWith("/invoices") ||
    pathname.startsWith("/payments") ||
    pathname.startsWith("/reports") ||
    pathname.startsWith("/settings");

  // Local dev bypass — skip auth entirely when running on localhost.
  //
  // NODE_ENV is the load-bearing half of this check and must stay. It is fixed
  // at build time on the server; `host` comes from the client and can be set to
  // anything, so a host-only test would let a request carrying
  // `Host: localhost` walk past every check below on a deployed build.
  // The same pair of conditions guards app/(admin)/layout.tsx and
  // app/(admin)/income/page.tsx — keep all three in step.
  const host = request.headers.get("host") ?? "";
  const isLocalDev =
    process.env.NODE_ENV === "development" &&
    (host.startsWith("localhost") || host.startsWith("127.0.0.1"));
  if (isLocalDev) {
    return supabaseResponse;
  }

  // Unauthenticated users trying to access protected routes → login
  if (!user && (isAdminRoute || isStrategyRoute)) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/login";
    return NextResponse.redirect(url);
  }

  // Team members (non-admin) can only access /strategy
  if (user && user.email !== ADMIN_EMAIL && !isStrategyRoute && !isAuthRoute && !isPortalRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/strategy";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
