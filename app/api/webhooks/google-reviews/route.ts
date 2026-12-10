import { NextResponse } from "next/server";
import { google } from "googleapis";
import { revalidatePath } from "next/cache";
import { supabase } from "@/lib/db";

// Construct API hostnames safely so copy-paste cannot strip subdomains or paths
const REVIEWS_HOST = ["mybusiness", "googleapis", "com"].join(".");
const GRAPH_HOST = ["graph", "facebook", "com"].join(".");

const STAR_RATING_MAP: Record<string, string> = {
  ONE: "1",
  TWO: "2",
  THREE: "3",
  FOUR: "4",
  FIVE: "5",
};

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (!body?.message?.data) {
      return NextResponse.json(
        { message: "No Pub/Sub data payload" },
        { status: 200 }
      );
    }

    // 1. Decode Pub/Sub Base64 payload
    const decodedString = Buffer.from(body.message.data, "base64")
      .toString("utf-8")
      .trim();

    let fullReviewName: string | undefined;

    if (decodedString.startsWith("{")) {
      const pubsubPayload = JSON.parse(decodedString);
      fullReviewName = pubsubPayload.review || pubsubPayload.reviewName;
    } else if (decodedString.startsWith("accounts/")) {
      fullReviewName = decodedString;
    }

    if (!fullReviewName) {
      console.warn(
        "Webhook received payload without review field:",
        decodedString
      );
      return NextResponse.json(
        { message: "No review path in payload" },
        { status: 200 }
      );
    }

    // Extract "accounts/{accountId}/locations/{locationId}" AND short "locations/{locationId}"
    const parts = fullReviewName.split("/reviews/");
    const fullLocationName = parts.at(0) || "";
    const shortLocationName = fullLocationName.includes("/locations/")
      ? `locations/${fullLocationName.split("/locations/")[1]}`
      : fullLocationName;
    const reviewId = parts.at(1) || fullReviewName;

    // 2. Prevent duplicate alerts if Pub/Sub retries
    // const existing = await sql`
    //   SELECT id FROM sent_alerts
    //   WHERE google_review_id = ${reviewId} AND status = 'sent'
    //   LIMIT 1
    // `;
    const { data: existing, error } = await supabase
      .from("sent_alerts")
      .select("id")
      .eq("google_review_id", reviewId)
      .eq("status", "sent");
    // if (existing.length > 0) {
    //   return NextResponse.json(
    //     { message: "Alert already processed" },
    //     { status: 200 }
    //   );
    // }
    if (existing && existing.length > 0) {
      return NextResponse.json(
        { message: "Alert already processed" },
        { status: 200 }
      );
    }

    // 3. Look up active branch (matches both "accounts/.../locations/..." and "locations/...")
    // const branchRows = await sql`
    //   SELECT
    //     cb.id AS branch_id,
    //     cb.client_id,
    //     cb.branch_name,
    //     c.refresh_token
    //   FROM client_branches cb
    //   JOIN clients c ON cb.client_id = c.id
    //   WHERE (
    //       cb.google_location_id = ${fullLocationName}
    //       OR cb.google_location_id = ${shortLocationName}
    //       OR cb.google_location_id LIKE ${"%" + shortLocationName}
    //     )
    //     AND cb.is_active = TRUE
    //     AND c.is_active = TRUE
    //   LIMIT 1
    // `;
    const { data: rawBranches, error: branchError } = await supabase
      .from("client_branches")
      .select(
        `
    branch_id:id,
    client_id,
    branch_name,
    clients!inner (
      refresh_token
    )
  `
      )
      .or(
        `google_location_id.eq.${fullLocationName},google_location_id.eq.${shortLocationName},google_location_id.like.%${shortLocationName}`
      )
      .eq("is_active", true)
      .eq("clients.is_active", true)
      .limit(1);

    // Flatten the nested `clients` object so `branchRows[0].refresh_token` matches your original SQL shape
    const branchRows = (rawBranches ?? []).map((row: any) => ({
      branch_id: row.branch_id,
      client_id: row.client_id,
      branch_name: row.branch_name,
      refresh_token: Array.isArray(row.clients)
        ? row.clients[0]?.refresh_token
        : row.clients?.refresh_token,
    }));

    const branchRecord = branchRows.at(0);

    if (!branchRecord) {
      console.warn(
        "Branch or client inactive/not found for:",
        fullLocationName
      );
      return NextResponse.json(
        { message: "Branch or client inactive/not found" },
        { status: 200 }
      );
    }

    // 4. Fetch enabled recipient WhatsApp numbers for this branch
    // const recipients = await sql`
    //   SELECT phone_number
    //   FROM alert_recipients
    //   WHERE branch_id = ${branchRecord.branch_id}
    //     AND is_enabled = TRUE
    // `;

    const { data: recipients, error: recipError } = await supabase
      .from("alert_recipients")
      .select("phone_number")
      .eq("branch_id", branchRecord.branch_id)
      .eq("is_enabled", true);

    if (recipients?.length === 0) {
      console.warn(
        "No enabled recipients for branch_id:",
        branchRecord.branch_id
      );
      return NextResponse.json(
        { message: "No enabled recipients for branch" },
        { status: 200 }
      );
    }

    const phoneList = recipients?.map((r) => r.phone_number);

    // 5. Authenticate with Google OAuth2 and fetch the review details
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI
    );
    oauth2Client.setCredentials({ refresh_token: branchRecord.refresh_token });

    const { token: accessToken } = await oauth2Client.getAccessToken();

    const reviewUrl = `https://${REVIEWS_HOST}/v4/${fullReviewName}`;
    console.log("Fetching Google Review URL:", reviewUrl);
    const reviewRes = await fetch(reviewUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!reviewRes.ok) {
      const errText = await reviewRes.text();
      console.error(
        "Failed to fetch review from Google:",
        reviewRes.status,
        errText
      );
      return NextResponse.json(
        { error: "Failed to fetch review" },
        { status: 500 }
      );
    }

    const review = await reviewRes.json();
    const numericRating = STAR_RATING_MAP[review.starRating] || "0";
    console.log(
      "Fetched review rating:",
      review.starRating,
      "->",
      numericRating
    );

    // 6. Trigger WhatsApp alerts only for low ratings (1 or 2 stars)
    if (numericRating === "1" || numericRating === "2") {
      const reviewerName = review.reviewer?.displayName || "Anonymous Customer";
      const cleanComment = (review.comment || "(No comment provided)")
        .replace(/[\r\n\t]+/g, " ")
        .trim();

      await sendDirectWhatsAppAlerts({
        clientId: branchRecord.client_id,
        branchId: branchRecord.branch_id,
        reviewId,
        phoneList: (phoneList as string[] | null) ?? [],
        branchLabel: branchRecord.branch_name,
        reviewerName,
        ratingValue: numericRating,
        reviewText: cleanComment,
      });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("Webhook processing error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

async function sendDirectWhatsAppAlerts({
  clientId,
  branchId,
  reviewId,
  phoneList,
  branchLabel,
  reviewerName,
  ratingValue,
  reviewText,
}: {
  clientId: number;
  branchId: number;
  reviewId: string;
  phoneList: string[];
  branchLabel: string;
  reviewerName: string;
  ratingValue: string;
  reviewText: string;
}) {
  const whatsappUrl = `https://${GRAPH_HOST}/v21.0/${process.env.META_PHONE_NUMBER_ID}/messages`;

  // Sanitize parameters for Meta Template rules (no empty strings, no newlines/tabs, max 1024 chars)
  const safeParam1 = `${branchLabel || "Branch"} - ${
    reviewerName || "Customer"
  }`
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 1000);

  const safeRating = String(ratingValue || "1").trim();

  const safeReviewText = (reviewText || "(No comment provided)")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 1000);

  for (const phone of phoneList) {
    const sanitizedPhone = phone.replace(/[^\d]/g, "");
    if (!sanitizedPhone) continue;

    const payload = {
      messaging_product: "whatsapp",
      to: sanitizedPhone,
      type: "template",
      template: {
        name: "low_rating_alert",
        language: { code: "en" }, // Verify in Meta Manager if this is "en" or "en_US"
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: safeParam1 },
              { type: "text", text: safeRating },
              { type: "text", text: safeReviewText },
            ],
          },
        ],
      },
    };

    try {
      const response = await fetch(whatsappUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.META_PERMANENT_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (response.ok) {
        const metaMessageId = data.messages?.at(0)?.id || null;
        // await sql`
        //   INSERT INTO sent_alerts (
        //     client_id,
        //     branch_id,
        //     google_review_id,
        //     reviewer_name,
        //     rating,
        //     review_comment,
        //     recipient_phone,
        //     meta_message_id,
        //     status
        //   )
        //   VALUES (
        //     ${clientId},
        //     ${branchId ?? null},
        //     ${reviewId},
        //     ${reviewerName ?? null},
        //     ${ratingValue != null ? Number(ratingValue) : null},
        //     ${reviewText ?? null},
        //     ${sanitizedPhone},
        //     ${metaMessageId},
        //     'sent'
        //   )
        // `;
        const { error } = await supabase.from("sent_alerts").insert({
          client_id: clientId,
          branch_id: branchId ?? null,
          google_review_id: reviewId,
          reviewer_name: reviewerName ?? null,
          rating: ratingValue != null ? Number(ratingValue) : null,
          review_comment: reviewText ?? null,
          recipient_phone: sanitizedPhone,
          meta_message_id: metaMessageId,
          status: "sent",
        });

        revalidatePath("/");
      } else {
        const errorMsg = data.error?.message || "Unknown Meta API error";
        console.error("Meta WhatsApp API error:", errorMsg, data);
        // await sql`
        //   INSERT INTO sent_alerts (
        //     client_id,
        //     branch_id,
        //     google_review_id,
        //     reviewer_name,
        //     rating,
        //     review_comment,
        //     recipient_phone,
        //     status,
        //     error_message
        //   )
        //   VALUES (
        //     ${clientId},
        //     ${branchId ?? null},
        //     ${reviewId},
        //     ${reviewerName ?? null},
        //     ${ratingValue != null ? Number(ratingValue) : null},
        //     ${reviewText ?? null},
        //     ${sanitizedPhone},
        //     'failed',
        //     ${errorMsg}
        //   )
        // `;
        const { error } = await supabase.from("sent_alerts").insert({
          client_id: clientId,
          branch_id: branchId ?? null,
          google_review_id: reviewId,
          reviewer_name: reviewerName ?? null,
          rating: ratingValue != null ? Number(ratingValue) : null,
          review_comment: reviewText ?? null,
          recipient_phone: sanitizedPhone,
          status: "failed",
          error_message: errorMsg,
        });

        revalidatePath("/");
      }
    } catch (err: any) {
      console.error("Network/DB error sending WhatsApp alert:", err);
      // await sql`
      //   INSERT INTO sent_alerts (
      //     client_id,
      //     branch_id,
      //     google_review_id,
      //     reviewer_name,
      //     rating,
      //     review_comment,
      //     recipient_phone,
      //     status,
      //     error_message
      //   )
      //   VALUES (
      //     ${clientId},
      //     ${branchId ?? null},
      //     ${reviewId},
      //     ${reviewerName ?? null},
      //     ${ratingValue != null ? Number(ratingValue) : null},
      //     ${reviewText ?? null},
      //     ${sanitizedPhone},
      //     'failed',
      //     ${err?.message || String(err)}
      //   )
      // `;
      const { error } = await supabase.from("sent_alerts").insert({
        client_id: clientId,
        branch_id: branchId ?? null,
        google_review_id: reviewId,
        reviewer_name: reviewerName ?? null,
        rating: ratingValue != null ? Number(ratingValue) : null,
        review_comment: reviewText ?? null,
        recipient_phone: sanitizedPhone,
        status: "failed",
        error_message: err?.message || String(err),
      });

      revalidatePath("/");
    }
  }
}

export async function GET() {
  try {
    // 1. Fetch the exact location ID and its matching client refresh_token

    // const [branch] = await sql`
    //   SELECT
    //     cb.google_location_id,
    //     c.refresh_token
    //   FROM client_branches cb
    //   JOIN clients c ON cb.client_id = c.id
    //   WHERE cb.is_active = TRUE
    //     AND c.is_active = TRUE
    //   ORDER BY cb.id DESC
    //   LIMIT 1
    // `;

    const { data: branch, error } = await supabase
      .from("client_branches")
      .select(
        `
    google_location_id,
    ...clients!inner (
      refresh_token
    )
  `
      )
      .eq("is_active", true)
      .eq("clients.is_active", true)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!branch?.google_location_id || !branch?.refresh_token) {
      return NextResponse.json(
        { error: "No active branch or refresh token found in database" },
        { status: 404 }
      );
    }

    // 2. Get fresh Google Access Token
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI
    );
    oauth2Client.setCredentials({ refresh_token: branch.refresh_token });
    const { token: accessToken } = await oauth2Client.getAccessToken();

    // 3. Call Reviews API using the exact stored google_location_id
    const res = await fetch(
      `https://${REVIEWS_HOST}/v4/accounts/109552095507652742956/locations/14392651723103790975/reviews`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
