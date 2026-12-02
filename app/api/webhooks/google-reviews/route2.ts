import { NextResponse } from "next/server";

const STAR_MAP: Record<string, string> = {
  ONE: "⭐ (1/5)",
  TWO: "⭐⭐ (2/5)",
  THREE: "⭐⭐⭐ (3/5)",
  FOUR: "⭐⭐⭐⭐ (4/5)",
  FIVE: "⭐⭐⭐⭐⭐ (5/5)",
};

async function getGoogleAccessToken() {
  const res = await fetch("https://googleapis.com", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN!,
      grant_type: "refresh_token",
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Google Token Error: ${JSON.stringify(data)}`);
  return data.access_token;
}

async function sendWhatsAppNotification(
  reviewerName: string,
  starRating: string,
  comment: string
) {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN!;
  const recipientPhone = process.env.NOTIFY_PHONE_NUMBER!; // e.g. "919876543210"

  const messageText =
    `📢 *New Google Review Received!*\n\n` +
    `*Customer:* ${reviewerName}\n` +
    `*Rating:* ${STAR_MAP[starRating] || starRating}\n` +
    `*Review:* ${comment}`;

  const res = await fetch(`https://facebook.com{phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: recipientPhone,
      type: "text",
      text: { body: messageText },
    }),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(`WhatsApp API Error: ${JSON.stringify(data)}`);
  return data;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!body.message?.data) {
      return NextResponse.json({ error: "No message data" }, { status: 400 });
    }

    // 1. Decode Pub/Sub payload
    const payload = JSON.parse(
      Buffer.from(body.message.data, "base64").toString("utf-8")
    );

    if (
      payload.notificationType !== "NEW_REVIEW" &&
      payload.notificationType !== "UPDATED_REVIEW"
    ) {
      return NextResponse.json({ ignored: true }, { status: 200 });
    }

    // 2. Get fresh Google Access Token
    const accessToken = await getGoogleAccessToken();

    // 3. Fetch the single review directly
    const reviewRes = await fetch(`https://googleapis.com{payload.review}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
    });
    const reviewData = await reviewRes.json();

    const reviewerName = reviewData.reviewer?.displayName || "Anonymous";
    const starRating = reviewData.starRating || "UNKNOWN";
    const comment = reviewData.comment || "(No comment text)";

    // 4. Send WhatsApp Message immediately
    await sendWhatsAppNotification(reviewerName, starRating, comment);

    // 5. Acknowledge Pub/Sub message
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("Webhook processing error:", error);
    return NextResponse.json({ error: "Failed to process" }, { status: 500 });
  }
}
