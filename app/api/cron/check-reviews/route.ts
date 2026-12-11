import { NextResponse } from "next/server";
import { supabase } from "@/lib/db";

const REVIEWS_HOST = ["mybusiness", "googleapis", "com"].join(".");
const GRAPH_HOST = ["graph", "facebook", "com"].join(".");
const OAUTH_HOST = ["oauth2", "googleapis", "com"].join(".");

const STAR_RATING_MAP: Record<string, string> = {
  ONE: "1",
  TWO: "2",
  THREE: "3",
  FOUR: "4",
  FIVE: "5",
};

async function getGoogleAccessToken(
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<string> {
  const res = await fetch(`https://${OAUTH_HOST}/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Accept-Encoding": "identity",
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Google token refresh failed: ${JSON.stringify(data)}`);
  }
  return data.access_token;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const authHeader = request.headers.get("authorization");
  const secret =
    searchParams.get("secret") || authHeader?.replace("Bearer ", "");

  const expectedSecret =
    process.env.delicia_cron_2026_secret || process.env.CRON_SECRET;

  if (expectedSecret && secret !== expectedSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { data: branches, error: branchError } = await supabase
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

    if (branchError) {
      throw new Error(`Supabase branches error: ${branchError.message}`);
    }

    let newlyAlertedCount = 0;
    const debugLogs: string[] = [];

    for (const branch of branches ?? []) {
      const { data: recipients } = await supabase
        .from("alert_recipients")
        .select("phone_number")
        .eq("branch_id", branch.branch_id)
        .eq("is_enabled", true);

      if (!recipients || recipients.length === 0) {
        debugLogs.push(`Branch ${branch.branch_id}: no enabled recipients`);
        continue;
      }

      const phoneList = recipients.map((r) => r.phone_number);

      const accessToken = await getGoogleAccessToken(
        process.env.GOOGLE_CLIENT_ID!,
        process.env.GOOGLE_CLIENT_SECRET!,
        branch.refresh_token
      );

      const listUrl = `https://${REVIEWS_HOST}/v4/${branch.google_location_id}/reviews?pageSize=5&orderBy=updateTime%20desc`;
      const res = await fetch(listUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!res.ok) {
        const errText = await res.text();
        console.error(`Fetch failed for branch ${branch.branch_id}:`, errText);
        debugLogs.push(`Branch ${branch.branch_id}: Google API ${res.status}`);
        continue;
      }

      const data = await res.json();
      const reviews = Array.isArray(data.reviews) ? data.reviews : [];
      debugLogs.push(`Branch ${branch.branch_id}: fetched ${reviews.length} reviews`);

      for (const review of reviews) {
        const numericRating = STAR_RATING_MAP[review.starRating] || "0";
        if (numericRating !== "1" && numericRating !== "2") continue;

        const updateTime = new Date(
          review.updateTime || review.createTime
        ).getTime();
        const isRecent = Date.now() - updateTime < 24 * 60 * 60 * 1000;
        if (!isRecent) {
          debugLogs.push(
            `Skipped old ${numericRating}-star review (${review.updateTime})`
          );
          continue;
        }

        const reviewId =
          review.reviewId || review.name?.split("/reviews/").at(1);
        if (!reviewId) continue;

        const { data: existing } = await supabase
          .from("sent_alerts")
          .select("id")
          .eq("google_review_id", reviewId)
          .eq("status", "sent");

        if (existing && existing.length > 0) continue;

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

        for (const phone of phoneList) {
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
            console.log("Meta success:", JSON.stringify(whatsappData));
            const { error: insertError } = await supabase
              .from("sent_alerts")
              .insert({
                client_id: branch.client_id,
                branch_id: branch.branch_id,
                google_review_id: reviewId,
                reviewer_name: reviewerName,
                rating: Number(numericRating),
                review_comment: safeReviewText,
                recipient_phone: sanitizedPhone,
                meta_message_id: whatsappData.messages?.at(0)?.id || null,
                status: "sent",
              });

            if (insertError) {
              console.error("Supabase insert error:", insertError.message);
            }
          } else {
            console.error(
              "Meta WhatsApp error:",
              whatsappRes.status,
              JSON.stringify(whatsappData)
            );
            debugLogs.push(
              `Meta error ${whatsappRes.status}: ${JSON.stringify(whatsappData)}`
            );
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      newlyAlertedCount,
      checkedBranches: branches?.length ?? 0,
      debugLogs,
    });
  } catch (error: any) {
    console.error("Cron fallback error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
