import { NextResponse } from "next/server";
import { google } from "googleapis";
import { supabase } from "@/lib/db";

// Construct API hostnames safely so copy-paste cannot strip subdomains or paths
const ACCOUNT_HOST = ["mybusinessaccountmanagement", "googleapis", "com"].join(
  "."
);
const NOTIF_HOST = ["mybusinessnotifications", "googleapis", "com"].join(".");
const INFO_HOST = ["mybusinessbusinessinformation", "googleapis", "com"].join(
  "."
);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.json(
      { error: "Missing authorization code" },
      { status: 400 }
    );
  }

  try {
    // 1. Exchange authorization code for OAuth2 tokens
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI
    );

    const OAUTH_HOST = ["oauth2", "googleapis", "com"].join(".");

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

    const accessToken = tokens.access_token;
    const refreshToken = tokens.refresh_token;

    if (!accessToken) {
      return NextResponse.json(
        { error: "Failed to retrieve Google access token", details: tokens },
        { status: 400 }
      );
    }

    // 2. Fetch Google Business Profile Account(s)
    const accountsUrl = `https://${ACCOUNT_HOST}/v1/accounts`;
    const accountsRes = await fetch(accountsUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!accountsRes.ok) {
      const errText = await accountsRes.text();
      console.error(
        "Failed to fetch GBP accounts:",
        accountsRes.status,
        errText
      );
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

    const googleAccountName: string = account.name; // e.g., "accounts/1160695535239926..."
    const businessDisplayName: string =
      account.accountName || "Client Business";

    // 3. Register your Google Cloud Pub/Sub Topic for Review Notifications
    if (process.env.GCP_PROJECT_ID && process.env.PUBSUB_TOPIC_NAME) {
      const pubsubTopic = `projects/${process.env.GCP_PROJECT_ID}/topics/${process.env.PUBSUB_TOPIC_NAME}`;
      const notifUrl = `https://${NOTIF_HOST}/v1/${googleAccountName}/notificationSetting?updateMask=pubsubTopic,notificationTypes`;

      const notifRes = await fetch(notifUrl, {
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

      const notifData = await notifRes.json();
      if (!notifRes.ok) {
        console.error("Failed to update GBP notificationSetting:", notifData);
      } else {
        console.log("GBP notificationSetting linked successfully:", notifData);
      }
    }

    // 4. Upsert Client safely (without user_id)

    const { data: existingClients, error } = await supabase
      .from("clients")
      .select("id")
      .eq("google_account_id", googleAccountName);

    let clientId: number;
    const existingClient = existingClients?.at(0);

    if (existingClient) {
      clientId = existingClient.id;
      // await sql`
      //   UPDATE clients
      //   SET
      //     business_name = ${businessDisplayName},
      //     refresh_token = COALESCE(${refreshToken || null}, refresh_token),
      //     is_active = TRUE
      //   WHERE id = ${clientId}
      // `;
      const updatePayload: {
        business_name: string;
        is_active: boolean;
        refresh_token?: string;
      } = {
        business_name: businessDisplayName,
        is_active: true,
      };

      if (refreshToken) {
        updatePayload.refresh_token = refreshToken;
      }

      const { error } = await supabase
        .from("clients")
        .update(updatePayload)
        .eq("id", clientId);
    } else {
      // const insertedClients = await sql`
      //   INSERT INTO clients (
      //     business_name,
      //     google_account_id,
      //     refresh_token,
      //     is_active
      //   )
      //   VALUES (
      //     ${businessDisplayName},
      //     ${googleAccountName},
      //     ${refreshToken || null},
      //     TRUE
      //   )
      //   RETURNING id
      // `;
      const { data: insertedClients, error } = await supabase
        .from("clients")
        .insert({
          business_name: businessDisplayName,
          google_account_id: googleAccountName,
          refresh_token: refreshToken || null,
          is_active: true,
        })
        .select("id");

      clientId = insertedClients?.at(0)!.id;
    }

    // 5. Fetch all locations (branches) under this Google Business account
    const locationsUrl = `https://${INFO_HOST}/v1/${googleAccountName}/locations?readMask=name,title,metadata`;
    const locationsRes = await fetch(locationsUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (locationsRes.ok) {
      const locationsData = await locationsRes.json();
      const locations = Array.isArray(locationsData.locations)
        ? locationsData.locations
        : [];

      for (const loc of locations) {
        const adminsUrl = `https://${ACCOUNT_HOST}/v1/${loc.name}/admins`;
        const adminsRes = await fetch(adminsUrl, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });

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

          // Skip locations where this account is only a MANAGER or SITE_MANAGER
          if (!isOwner) continue;
        }
        const fullLocationId = loc.name.startsWith("accounts/")
          ? loc.name
          : `${googleAccountName}/${loc.name}`;
        const branchTitle = loc.title || "Main Branch";
        // const existingBranches = await sql`
        //   SELECT id FROM client_branches
        //   WHERE google_location_id = ${fullLocationId}
        //   LIMIT 1
        // `;
        const { data: existingBranches, error } = await supabase
          .from("client_branches")
          .select("id")
          .eq("google_location_id", fullLocationId);
        const existingBranch = existingBranches?.at(0);
        if (existingBranch) {
          // await sql`
          //   UPDATE client_branches
          //   SET
          //     client_id = ${clientId},
          //     google_account_id = ${googleAccountName},
          //     branch_name = ${branchTitle},
          //     is_active = TRUE
          //   WHERE id = ${existingBranch.id}
          // `;
          const updatePayload: {
            client_id: number;
            google_account_id: string;
            branch_name: string;
            is_active: boolean;
          } = {
            client_id: clientId,
            google_account_id: googleAccountName,
            branch_name: branchTitle,
            is_active: true,
          };
          const { error } = await supabase
            .from("client_branches")
            .update(updatePayload)
            .eq("id", existingBranch.id);
        } else {
          // await sql`
          //   INSERT INTO client_branches (
          //     client_id,
          //     google_account_id,
          //     google_location_id,
          //     branch_name,
          //     is_active
          //   )
          //   VALUES (
          //     ${clientId},
          //     ${googleAccountName},
          //     ${fullLocationId},
          //     ${branchTitle},
          //     TRUE
          //   )
          // `;
          const { error } = await supabase.from("client_branches").insert({
            client_id: clientId,
            google_account_id: googleAccountName,
            google_location_id: fullLocationId,
            branch_name: branchTitle,
            is_active: true,
          });
        }
      }
    } else {
      console.error("Failed to fetch locations:", await locationsRes.text());
    }

    // 6. Redirect back to your branches page
    return NextResponse.redirect(new URL("/", request.url));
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
