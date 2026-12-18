import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { supabase } from "@/lib/db";

const ADMIN_EMAIL = process.env.SUPER_ADMIN_EMAIL || "shersoftware@gmail.com";

export async function PATCH(request: Request) {
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll: () => cookieStore.getAll(),
        },
      }
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || user.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const { clientId, is_active } = body;

    if (!clientId || !is_active) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const isApproved = is_active;
    const { data: checkRows } = await supabase.from("clients").select("id");
    console.log(
      "VISIBLE CLIENT IDS:",
      checkRows,
      "TARGET:",
      clientId,
      typeof clientId
    );
    const { data, error } = await supabase
      .from("clients")
      .update({ is_active: isApproved })
      .eq("id", clientId)
      .select("id, is_active");

    console.log("UPDATE RESULT:", { data, error });
    if (error) {
      throw new Error(error.message);
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
