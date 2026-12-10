import { NextResponse } from "next/server";
import { google } from "googleapis";
import { supabase } from "@/lib/db";

const REVIEWS_HOST = ["mybusiness", "googleapis", "com"].join(".");
const GRAPH_HOST = ["graph", "facebook", "com"].join(".");

const STAR_RATING_MAP: Record<string, string> = {
  ONE: "1",
  TWO: "2",
  THREE: "3",
  FOUR: "4",
  FIVE: "5",
};

export async function GET(request: Request) {
  // Optional: Protect endpoint with a secret token
  const { searchParams } = new URL(request.url);
  const authHeader = request.headers.get("authorization");
  const secret =
    searchParams.get("secret") || authHeader?.replace("Bearer ", "");

  if (process.env.CRON_SECRET && secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // 1. Get all active branches with their client refresh_token
    const { data: branches, error } = await supabase
      .from("client_branches")
      .select(
        `
    branch_id:id,
    client_id,
    branch_name,
    google_location_id,
    ...clients!inner (
      refresh_token
    )
  `
      )
      .eq("is_active", true)
      .eq("clients.is_active", true)
      .not("clients.refresh_token", "is", null);

    let newlyAlertedCount = 0;

    for (const branch of branches ?? []) {
      // 2. Get enabled recipients for this branch

      // const recipients = await sql`
      //   SELECT phone_number
      //   FROM alert_recipients
      //   WHERE branch_id = ${branch.branch_id}
      //     AND is_enabled = TRUE
      // `;
      const { data: recipients, error } = await supabase
        .from("alert_recipients")
        .select("phone_number")
        .eq("branch_id", branch.branch_id)
        .eq("is_enabled", true);

      if (recipients?.length === 0) continue;

      const phoneList = recipients?.map((r) => r.phone_number);

      // 3. Get Google OAuth Access Token
      const oauth2Client = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        process.env.GOOGLE_REDIRECT_URI
      );
      oauth2Client.setCredentials({ refresh_token: branch.refresh_token });
      const { token: accessToken } = await oauth2Client.getAccessToken();

      // 4. Fetch only the 5 newest reviews for speed & low quota usage
      const listUrl = `https://${REVIEWS_HOST}/v4/${branch.google_location_id}/reviews?pageSize=5&orderBy=updateTime%20desc`;
      const res = await fetch(listUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!res.ok) {
        console.error(
          `Fallback fetch failed for branch ${branch.branch_id}:`,
          await res.text()
        );
        continue;
      }

      const data = await res.json();
      const reviews = Array.isArray(data.reviews) ? data.reviews : [];

      for (const review of reviews) {
        const numericRating = STAR_RATING_MAP[review.starRating] || "0";
        if (numericRating !== "1" && numericRating !== "2") continue;

        // Only process reviews updated in the last 24 hours (prevents alerting on old historical reviews)
        const updateTime = new Date(
          review.updateTime || review.createTime
        ).getTime();
        const isRecent = Date.now() - updateTime < 24 * 60 * 60 * 1000;
        if (!isRecent) continue;

        const reviewId =
          review.reviewId || review.name?.split("/reviews/").at(1);
        if (!reviewId) continue;

        // 5. Skip if Pub/Sub (or an earlier cron run) already sent this alert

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

        if (existing && existing?.length > 0) continue;

        // 6. Send WhatsApp Template Alert
        const reviewerName =
          review.reviewer?.displayName || "Anonymous Customer";
        const safeParam1 = `${branch.branch_name || "Branch"} - ${reviewerName}`
          .replace(/[\r\n\t]+/g, " ")
          .trim()
          .slice(0, 1000);
        const safeReviewText = (review.comment || "(No comment provided)")
          .replace(/[\r\n\t]+/g, " ")
          .replace(/\s{2,}/g, " ")
          .trim()
          .slice(0, 1000);

        for (const phone of phoneList ?? []) {
          const sanitizedPhone = phone.replace(/[^\d]/g, "");
          if (!sanitizedPhone) continue;

          const whatsappRes = await fetch(
            `https://${GRAPH_HOST}/v21.0/${process.env.META_PHONE_NUMBER_ID}/messages`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${process.env.META_PERMANENT_TOKEN}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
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
                        { type: "text", text: safeParam1 },
                        { type: "text", text: numericRating },
                        { type: "text", text: safeReviewText },
                      ],
                    },
                  ],
                },
              }),
            }
          );

          const whatsappData = await whatsappRes.json();

          if (whatsappRes.ok) {
            newlyAlertedCount++;
            // await sql`
            //   INSERT INTO sent_alerts (
            //     client_id, branch_id, google_review_id, reviewer_name, rating, review_comment, recipient_phone, meta_message_id, status
            //   )
            //   VALUES (
            //     ${branch.client_id}, ${
            //   branch.branch_id
            // }, ${reviewId}, ${reviewerName},
            //     ${Number(numericRating)}, ${safeReviewText}, ${sanitizedPhone},
            //     ${whatsappData.messages?.at(0)?.id || null}, 'sent'
            //   )
            // `;
            const { error } = await supabase.from("sent_alerts").insert({
              client_id: branch.client_id,
              branch_id: branch.branch_id,
              google_review_id: reviewId,
              reviewer_name: reviewerName ?? null,
              rating: Number(numericRating),
              review_comment: safeReviewText,
              recipient_phone: sanitizedPhone,
              meta_message_id: whatsappData.messages?.at(0)?.id || null,
              status: "sent",
            });
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      newlyAlertedCount,
      checkedBranches: branches?.length,
    });
  } catch (error: any) {
    console.error("Cron fallback error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
