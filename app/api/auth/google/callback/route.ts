import { NextResponse } from "next/server";
import { google } from "googleapis";
import sql from "@/lib/db";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  // If you pass the logged-in userId via OAuth `state`, extract it here:
  const userId = searchParams.get("state");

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

    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    const accessToken = tokens.access_token;
    const refreshToken = tokens.refresh_token;

    if (!accessToken) {
      return NextResponse.json(
        { error: "Failed to retrieve Google access token" },
        { status: 400 }
      );
    }

    // 2. Fetch Google Business Profile Account(s)
    const accountsRes = await fetch("https://googleapis.com", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!accountsRes.ok) {
      const errText = await accountsRes.text();
      console.error("Failed to fetch GBP accounts:", errText);
      return NextResponse.json(
        { error: "Failed to fetch Google Business accounts" },
        { status: 500 }
      );
    }

    const accountsData = await accountsRes.json();
    const account = accountsData.accounts?.[0]; // e.g., { name: "accounts/123456789", accountName: "..." }

    if (!account?.name) {
      return NextResponse.json(
        { error: "No Google Business Profile account found" },
        { status: 404 }
      );
    }

    const googleAccountName: string = account.name; // "accounts/123456789"
    const businessDisplayName: string =
      account.accountName || "Client Business";

    // 3. Register your Google Cloud Pub/Sub Topic for Review Notifications
    const pubsubTopic = `projects/${process.env.GCP_PROJECT_ID}/topics/${process.env.TOPIC_NAME}`;

    const notifRes = await fetch(
      `https://googleapis.com{googleAccountName}/notificationSetting?updateMask=pubsubTopic,notificationTypes`,
      {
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
      }
    );

    const notifData = await notifRes.json();
    if (!notifRes.ok) {
      console.error("Failed to update GBP notificationSetting:", notifData);
    } else {
      console.log("GBP notificationSetting linked successfully:", notifData);
    }

    // 4. Save or update the client in your database
    // Note: Adjust columns (e.g. user_id, google_account_id) to match your exact `clients` table schema
    const [clientRecord] = await sql`
      INSERT INTO clients (
        user_id,
        client_name,
        google_account_id,
        refresh_token,
        is_active
      )
      VALUES (
        ${userId ? Number(userId) : 1},
        ${businessDisplayName},
        ${googleAccountName},
        ${refreshToken || null},
        TRUE
      )
      ON CONFLICT (google_account_id)
      DO UPDATE SET
        refresh_token = COALESCE(EXCLUDED.refresh_token, clients.refresh_token),
        is_active = TRUE
      RETURNING id
    `;

    // 5. Fetch all locations (branches) under this Google Business account
    const locationsRes = await fetch(
      `https://googleapis.com{googleAccountName}/locations?readMask=name,title`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (locationsRes.ok) {
      const locationsData = await locationsRes.json();
      const locations = locationsData.locations || [];

      for (const loc of locations) {
        // loc.name from v1 Business Information API is "locations/987654321".
        // Combine with googleAccountName so it matches your webhook's "accounts/123/locations/987654321" format:
        const fullLocationId = loc.name.startsWith("accounts/")
          ? loc.name
          : `${googleAccountName}/${loc.name}`;
        const branchTitle = loc.title || "Main Branch";

        await sql`
          INSERT INTO client_branches (
            client_id,
            google_location_id,
            branch_name,
            is_active
          )
          VALUES (
            ${clientRecord.id},
            ${fullLocationId},
            ${branchTitle},
            TRUE
          )
          ON CONFLICT (google_location_id)
          DO UPDATE SET
            branch_name = EXCLUDED.branch_name,
            is_active = TRUE
        `;
      }
    } else {
      console.error("Failed to fetch locations:", await locationsRes.text());
    }

    // 6. Redirect back to your dashboard/branches page after syncing
    return NextResponse.redirect(
      new URL("/branches?connected=true", request.url)
    );
  } catch (error) {
    console.error("Google OAuth Callback Error:", error);
    return NextResponse.json(
      { error: "Failed to complete Google Business Profile sync" },
      { status: 500 }
    );
  }
}