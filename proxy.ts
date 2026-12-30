import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
const ADMIN_EMAIL = process.env.SUPER_ADMIN_EMAIL || "shersoftware@gmail.com";

export async function proxy(request: NextRequest) {

   const path = request.nextUrl.pathname;

 if (
    path.startsWith('/api/webhooks') ||
    path.startsWith('/api/billing') ||
    path.startsWith('/policy')
  ) {
    return NextResponse.next();
  }


 let response = NextResponse.next({ request });

  const supabase = createServerClient(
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
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();


  // 1. Public routes that do NOT require login
  const isPublicRoute =
    path === "/login" ||
    path.startsWith("/auth") ||
    path.startsWith("/api/cron") ||
    path.startsWith("/api/auth");

  // 2. Not logged in & trying to load protected pages -> redirect to /login
  if (!user && !isPublicRoute) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }

  // 3. Protect /admin and /api/admin strictly for admin email
  const isAdminRoute = path.startsWith("/admin") || path.startsWith("/api/admin");
  if (isAdminRoute) {
    if (!user || user.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
  }

  // 4. Logged-in user visiting /login -> send admin to /admin, tenants to /dashboard
  if (user && path === "/login") {
    const isAdmin = user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
    return NextResponse.redirect(
      new URL(isAdmin ? "/admin" : "/dashboard", request.url)
    );
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
