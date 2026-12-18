import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { supabase } from "@/lib/db";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(
        "Missing authorization code"
      )}`
    );
  }

  const cookieStore = await cookies();
  const supabaseAuth = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        },
      },
    }
  );

  const { data: sessionData, error: sessionError } =
    await supabaseAuth.auth.exchangeCodeForSession(code);

  if (sessionError || !sessionData.user) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(
        sessionError?.message || "Authentication failed"
      )}`
    );
  }

  const user = sessionData.user;
  console.log(user);

  // Check if this user already has a tenant record in `clients`
  const { data: existingClient } = await supabase
    .from("clients")
    .select("id, is_active")
    .eq("user_id", user.id)
    .maybeSingle();

  let approvalStatus = existingClient?.is_active;

  // First-time sign-up -> create a "pending" tenant row using `business_name`
  if (!existingClient) {
    const { data: newClient, error: insertError } = await supabase
      .from("clients")
      .insert({
        user_id: user.id,
        business_name:
          user.user_metadata?.full_name ||
          user.email?.split("@")[0] ||
          "New Business",
        is_active: false,
        email: user.email,
      })
      .select("is_active")
      .single();

    console.log("NEW CLIENT:", newClient);
    console.log("INSERT ERROR:", insertError);

    if (insertError) {
      return NextResponse.redirect(
        `${origin}/login?error=${encodeURIComponent(
          "Failed to register tenant profile"
        )}`
      );
    }
    approvalStatus = newClient.is_active;
  }

  if (user.email?.toLowerCase() === "shersoftware@gmail.com") {
    return NextResponse.redirect(`${origin}/admin`);
  }

  if (approvalStatus === true) {
    return NextResponse.redirect(`${origin}/dashboard`);
  }

  return NextResponse.redirect(`${origin}/pending-approval`);
}
