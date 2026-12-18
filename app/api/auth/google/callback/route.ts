import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

// Bypasses RLS safely on the server
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// 👇 2. Keep your existing constants right below it:
const ACCOUNT_HOST = ["mybusinessaccountmanagement", "googleapis", "com"].join(".");
const NOTIF_HOST = ["mybusinessnotifications", "googleapis", "com"].join(".");
const INFO_HOST = ["mybusinessbusinessinformation", "googleapis", "com"].join(".");
const OAUTH_HOST = ["oauth2", "googleapis", "com"].join(".");

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.json(
      { error: "Missing authorization code" },
      { status: 400 }
    );
  }

  try {
    // 0. Identify the currently logged-in Supabase user from cookies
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

    const {
      data: { user },
    } = await supabaseAuth.auth.getUser();

    if (!user) {
      return NextResponse.redirect(
        `${origin}/login?error=Please+sign+in+first`
      );
    }

    // 1. Exchange authorization code for Google Business Profile OAuth2 tokens
    const tokenRes = await fetch(`https://${OAUTH_HOST}/token`, {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept-Encoding": "identity",
      },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: process.env.GOOGLE_REDIRECT_URI!,
        grant_type: "authorization_code",
      }),
    });

    const tokens = await tokenRes.json();

    if (!tokenRes.ok || !tokens.access_token) {
      return NextResponse.json(
        {
          error: "Failed to retrieve Google access token",
          details: tokens,
        },
        { status: 400 }
      );
    }

    const accessToken: string = tokens.access_token;
    const refreshToken: string | undefined = tokens.refresh_token;

    // 2. Fetch Google Business Profile Account(s)
    const accountsRes = await fetch(`https://${ACCOUNT_HOST}/v1/accounts`, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!accountsRes.ok) {
      const errText = await accountsRes.text();
      return NextResponse.json(
        { error: "Failed to fetch Google Business accounts", details: errText },
        { status: 500 }
      );
    }

    const accountsData = await accountsRes.json();
    const accountList = Array.isArray(accountsData.accounts)
      ? accountsData.accounts
      : [];
    const ownedAccounts = accountList.filter(
      (acc: any) =>
        acc.type === "PERSONAL" ||
        acc.role === "PRIMARY_OWNER" ||
        acc.role === "OWNER"
    );
    const account = ownedAccounts.at(0);

    if (!account?.name) {
      return NextResponse.json(
        {
          error:
            "No owned Google Business Profile account found (only manager accounts detected)",
        },
        { status: 404 }
      );
    }

    const googleAccountName: string = account.name;
    const businessDisplayName: string =
      account.accountName || "Client Business";

    // 3. Register Google Cloud Pub/Sub Topic for Review Notifications
    if (process.env.GCP_PROJECT_ID && process.env.PUBSUB_TOPIC_NAME) {
      const pubsubTopic = `projects/${process.env.GCP_PROJECT_ID}/topics/${process.env.PUBSUB_TOPIC_NAME}`;
      const notifUrl = `https://${NOTIF_HOST}/v1/${googleAccountName}/notificationSetting?updateMask=pubsubTopic,notificationTypes`;

      await fetch(notifUrl, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: `${googleAccountName}/notificationSetting`,
          pubsubTopic,
          notificationTypes: ["NEW_REVIEW", "UPDATED_REVIEW"],
        }),
      });
    }

    // 4. Find existing client safely (checks user_id -> google_account_id -> email)
    let existingClient: { id: number; is_active: boolean } | null = null;

    // 1st check: by user_id
    const { data: byUser, error: userErr } = await supabaseAdmin
      .from("clients")
      .select("id, is_active")
      .eq("user_id", user.id)
      .limit(1);

    if (userErr) console.error("Client lookup by user_id error:", userErr);
    if (byUser && byUser.length > 0) {
      existingClient = byUser[0];
    }

    // 2nd check: by google_account_id
    if (!existingClient) {
      const { data: byGoogle, error: googleErr } = await supabaseAdmin
        .from("clients")
        .select("id, is_active")
        .eq("google_account_id", googleAccountName)
        .limit(1);

      if (googleErr)
        console.error("Client lookup by google_account_id error:", googleErr);
      if (byGoogle && byGoogle.length > 0) {
        existingClient = byGoogle[0];
      }
    }

    // 3rd check: by email (catches rows created on signup before Google OAuth)
    if (!existingClient && user.email) {
      const { data: byEmail, error: emailErr } = await supabaseAdmin
        .from("clients")
        .select("id, is_active")
        .eq("email", user.email)
        .limit(1);

      if (emailErr) console.error("Client lookup by email error:", emailErr);
      if (byEmail && byEmail.length > 0) {
        existingClient = byEmail[0];
      }
    }

    let clientId: number;
    const is_active = existingClient?.is_active ?? false;

    if (existingClient) {
      clientId = existingClient.id;
      const updatePayload: Record<string, any> = {
        user_id: user.id,
        email: user.email,
        business_name: businessDisplayName,
        google_account_id: googleAccountName,
      };

      if (refreshToken) {
        updatePayload.refresh_token = refreshToken;
      }

      const { error: updateError } = await supabaseAdmin
        .from("clients")
        .update(updatePayload)
        .eq("id", clientId);

      if (updateError) {
        throw new Error(`Failed to update client: ${updateError.message}`);
      }
    } else {
      const { data: insertedClient, error: insertError } = await supabaseAdmin
        .from("clients")
        .insert({
          user_id: user.id,
          email: user.email,
          business_name: businessDisplayName,
          google_account_id: googleAccountName,
          refresh_token: refreshToken || null,
          is_active: false,
        })
        .select("id, is_active")
        .single();

      if (insertError || !insertedClient) {
        throw new Error(`Failed to save client: ${insertError?.message}`);
      }
      clientId = insertedClient.id;
    }

    // 5. Fetch all owned locations (branches) under this Google Business account
    const locationsUrl = `https://${INFO_HOST}/v1/${googleAccountName}/locations?readMask=name,title,metadata`;
    const locationsRes = await fetch(locationsUrl, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (locationsRes.ok) {
      const locationsData = await locationsRes.json();
      const locations = Array.isArray(locationsData.locations)
        ? locationsData.locations
        : [];

      for (const loc of locations) {
        const adminsRes = await fetch(
          `https://${ACCOUNT_HOST}/v1/${loc.name}/admins`,
          {
            cache: "no-store",
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );

        if (adminsRes.ok) {
          const adminsData = await adminsRes.json();
          const admins = Array.isArray(adminsData.admins)
            ? adminsData.admins
            : [];
          const isOwner = admins.some(
            (admin: any) =>
              admin.account === googleAccountName &&
              (admin.role === "PRIMARY_OWNER" || admin.role === "OWNER")
          );

          if (!isOwner) continue;
        }

        const fullLocationId = loc.name.startsWith("accounts/")
          ? loc.name
          : `${googleAccountName}/${loc.name}`;
        const branchTitle = loc.title || "Main Branch";

        const { data: existingBranch } = await supabaseAdmin
          .from("client_branches")
          .select("id")
          .eq("google_location_id", fullLocationId)
          .limit(1)
          .single();

        if (existingBranch) {
          await supabaseAdmin
            .from("client_branches")
            .update({
              client_id: clientId,
              google_account_id: googleAccountName,
              branch_name: branchTitle,
              is_active: true,
            })
            .eq("id", existingBranch.id);
        } else {
          await supabaseAdmin.from("client_branches").insert({
            client_id: clientId,
            google_account_id: googleAccountName,
            google_location_id: fullLocationId,
            branch_name: branchTitle,
            is_active: true,
          });
        }
      }
    }

    // 6. Redirect based on approval status
    if (is_active) {
      return NextResponse.redirect(`${origin}/dashboard`);
    }
    return NextResponse.redirect(`${origin}/pending-approval`);
  } catch (error: any) {
    console.error("Google OAuth Callback Error:", error);
    return NextResponse.json(
      {
        error: "Failed to complete Google Business Profile sync",
        details: error?.message || String(error),
      },
      { status: 500 }
    );
  }
}
