import { NextResponse } from "next/server";
import { google } from "googleapis";
import { revalidatePath } from "next/cache";
import sql from "@/lib/db";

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

    // 1. Decode Pub/Sub Base64 payload (supports both JSON objects and raw strings)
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

    // Extract location path: "accounts/{accountId}/locations/{locationId}"
    const parts = fullReviewName.split("/reviews/");
    const fullLocationName = parts.at(0) || "";
    const reviewId = parts.at(1) || fullReviewName;

    // 2. Prevent duplicate alerts if Pub/Sub retries
    const existing = await sql`
      SELECT id FROM sent_alerts
      WHERE google_review_id = ${reviewId} AND status = 'sent'
      LIMIT 1
    `;
    if (existing.length > 0) {
      return NextResponse.json(
        { message: "Alert already processed" },
        { status: 200 }
      );
    }

    // 3. Look up active branch, client_id, and refresh_token
    const branchRows = await sql`
      SELECT 
        cb.id AS branch_id,
        cb.client_id,
        cb.branch_name,
        c.refresh_token
      FROM client_branches cb
      JOIN clients c ON cb.client_id = c.id
      WHERE cb.google_location_id = ${fullLocationName}
        AND cb.is_active = TRUE
        AND c.is_active = TRUE
      LIMIT 1
    `;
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
    const recipients = await sql`
      SELECT phone_number
      FROM alert_recipients
      WHERE branch_id = ${branchRecord.branch_id}
        AND is_enabled = TRUE
    `;

    if (recipients.length === 0) {
      console.warn(
        "No enabled recipients for branch_id:",
        branchRecord.branch_id
      );
      return NextResponse.json(
        { message: "No enabled recipients for branch" },
        { status: 200 }
      );
    }

    const phoneList = recipients.map((r) => r.phone_number);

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
        { status: 200 }
      );
    }

    const review = await reviewRes.json();
    const numericRating = STAR_RATING_MAP[review.starRating] || "0";

    // 6. Trigger WhatsApp alerts only for low ratings (1 or 2 stars)
    if (numericRating === "1" || numericRating === "2") {
      const reviewerName = review.reviewer?.displayName || "Anonymous Customer";
      const cleanComment = (review.comment || "No written comment provided.")
        .replace(/[\r\n\t]+/g, " ")
        .trim();

      await sendDirectWhatsAppAlerts({
        clientId: branchRecord.client_id,
        branchId: branchRecord.branch_id,
        reviewId,
        phoneList,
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
      { status: 200 }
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

  for (const phone of phoneList) {
    const sanitizedPhone = phone.replace(/[^\d]/g, "");

    const payload = {
      messaging_product: "whatsapp",
      to: sanitizedPhone,
      type: "template",
      template: {
        name: "low_rating_alert",
        language: { code: "en" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: `${branchLabel} - ${reviewerName}` },
              { type: "text", text: ratingValue },
              { type: "text", text: reviewText },
            ],
          },
        ],
      },
    };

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
      await sql`
  INSERT INTO sent_alerts (
    client_id, branch_id, google_review_id, reviewer_name, rating, review_comment, recipient_phone, meta_message_id, status
  )
  VALUES (
    ${clientId},
    ${branchId ?? null},
    ${reviewId},
    ${reviewerName ?? null},
    ${ratingValue != null ? Number(ratingValue) : null},
    ${reviewText ?? null},
    ${sanitizedPhone},
    ${metaMessageId ?? null},
    'sent'
  )
`;

      revalidatePath("/");
    } else {
      const errorMsg = data.error?.message || "Unknown Meta API error";
      console.error("Meta WhatsApp API error:", errorMsg, data);
      await sql`
        INSERT INTO sent_alerts (
          client_id, branch_id, google_review_id, reviewer_name, rating, review_comment, recipient_phone, status, error_message
        )
        VALUES (
          ${clientId}, ${branchId}, ${reviewId}, ${reviewerName}, ${Number(
        ratingValue
      )}, ${reviewText}, ${sanitizedPhone}, 'failed', ${errorMsg}
        )
      `;
    }
  }
}
export async function GET() {
  try {
    const [client] = await sql`
      SELECT refresh_token FROM clients WHERE is_active = TRUE LIMIT 1
    `;
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI
    );
    oauth2Client.setCredentials({ refresh_token: client.refresh_token });
    const { token: accessToken } = await oauth2Client.getAccessToken();

    // Fetch reviews for Delicia Restaurant (branch_id 18)
    const res = await fetch(
      `https://${REVIEWS_HOST}/v4/accounts/116069553523992003174/locations/5345984249731330050/reviews`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
