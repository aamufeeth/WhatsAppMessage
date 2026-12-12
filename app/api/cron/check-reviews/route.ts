// import { NextResponse } from "next/server";
// import { supabase } from "@/lib/db";

// const REVIEWS_HOST = ["mybusiness", "googleapis", "com"].join(".");
// const GRAPH_HOST = ["graph", "facebook", "com"].join(".");
// const OAUTH_HOST = ["oauth2", "googleapis", "com"].join(".");
// const SERP_HOST = ["serpapi", "com"].join(".");

// const STAR_RATING_MAP: Record<string, string> = {
//   ONE: "1",
//   TWO: "2",
//   THREE: "3",
//   FOUR: "4",
//   FIVE: "5",
// };

// interface NormalizedReview {
//   source: "GBP_API" | "PUBLIC_MAPS_SERP";
//   reviewId: string;
//   reviewerName: string;
//   numericRating: string;
//   comment: string;
//   timestampMs: number;
// }

// async function getGoogleAccessToken(
//   clientId: string,
//   clientSecret: string,
//   refreshToken: string
// ): Promise<string> {
//   const res = await fetch(`https://${OAUTH_HOST}/token`, {
//     method: "POST",
//     cache: "no-store",
//     headers: {
//       "Content-Type": "application/x-www-form-urlencoded",
//       "Accept-Encoding": "identity",
//     },
//     body: new URLSearchParams({
//       client_id: clientId,
//       client_secret: clientSecret,
//       refresh_token: refreshToken,
//       grant_type: "refresh_token",
//     }),
//   });

//   const data = await res.json();
//   if (!res.ok) {
//     throw new Error(`Google token refresh failed: ${JSON.stringify(data)}`);
//   }
//   return data.access_token;
// }

// async function fetchGbpReviews(
//   googleLocationId: string,
//   accessToken: string
// ): Promise<NormalizedReview[]> {
//   const listUrl = `https://${REVIEWS_HOST}/v4/${googleLocationId}/reviews?pageSize=15&orderBy=updateTime%20desc`;
//   const res = await fetch(listUrl, {
//     cache: "no-store",
//     headers: { Authorization: `Bearer ${accessToken}` },
//   });

//   if (!res.ok) {
//     const errText = await res.text();
//     throw new Error(`GBP API ${res.status}: ${errText}`);
//   }

//   const data = await res.json();
//   const reviews = Array.isArray(data.reviews) ? data.reviews : [];

//   return reviews
//     .map((review: any): NormalizedReview | null => {
//       const reviewId = review.reviewId || review.name?.split("/reviews/").at(1);
//       if (!reviewId) return null;

//       const parsedGbpTime = new Date(
//         review.updateTime || review.createTime || ""
//       ).getTime();

//       return {
//         source: "GBP_API",
//         reviewId,
//         reviewerName: review.reviewer?.displayName || "Anonymous Customer",
//         numericRating: STAR_RATING_MAP[review.starRating] || "0",
//         comment: review.comment || "(No comment provided)",
//         timestampMs: Number.isNaN(parsedGbpTime) ? Date.now() : parsedGbpTime,
//       };
//     })
//     .filter((r: NormalizedReview | null): r is NormalizedReview => r !== null);
// }

// async function fetchPublicMapsReviews(
//   dataId: string,
//   serpApiKey: string
// ): Promise<NormalizedReview[]> {
//   const params = new URLSearchParams({
//     engine: "google_maps_reviews",
//     data_id: dataId,
//     sort_by: "newestFirst",
//     api_key: serpApiKey,
//   });

//   const res = await fetch(`https://${SERP_HOST}/search.json?${params}`, {
//     cache: "no-store",
//   });

//   if (!res.ok) {
//     const errText = await res.text();
//     throw new Error(`SERP API ${res.status}: ${errText}`);
//   }

//   const data = await res.json();
//   const reviews = Array.isArray(data.reviews) ? data.reviews : [];

//   return reviews
//     .map((review: any): NormalizedReview | null => {
//       const reviewId = review.review_id;
//       if (!reviewId) return null;

//       const parsedTime = review.iso_date
//         ? new Date(review.iso_date).getTime()
//         : Date.now();

//       return {
//         source: "PUBLIC_MAPS_SERP",
//         reviewId,
//         reviewerName: review.user?.name || "Anonymous Customer",
//         numericRating: String(Math.round(Number(review.rating || 0))),
//         comment: review.snippet || review.text || "(No comment provided)",
//         timestampMs: Number.isNaN(parsedTime) ? Date.now() : parsedTime,
//       };
//     })
//     .filter((r: NormalizedReview | null): r is NormalizedReview => r !== null);
// }

// async function resolveAndCacheDataId(
//   branch: {
//     branch_id: number;
//     branch_name: string;
//     google_maps_data_id?: string | null;
//   },
//   serpApiKey: string
// ): Promise<string | null> {
//   if (branch.google_maps_data_id) {
//     return branch.google_maps_data_id;
//   }

//   const query = branch.branch_name.toLowerCase().includes("malappuram")
//     ? branch.branch_name
//     : `${branch.branch_name} Malappuram Kerala`;

//   const params = new URLSearchParams({
//     engine: "google_maps",
//     q: query,
//     api_key: serpApiKey,
//   });

//   const res = await fetch(`https://${SERP_HOST}/search.json?${params}`, {
//     cache: "no-store",
//   });
//   if (!res.ok) return null;

//   const data = await res.json();
//   const foundDataId =
//     data.place_results?.data_id || data.local_results?.[0]?.data_id || null;

//   if (foundDataId) {
//     await supabase
//       .from("client_branches")
//       .update({ google_maps_data_id: foundDataId })
//       .eq("id", branch.branch_id);
//   }

//   return foundDataId;
// }

// export async function GET(request: Request) {
//   const { searchParams } = new URL(request.url);
//   const authHeader = request.headers.get("authorization");
//   const secret =
//     searchParams.get("secret") || authHeader?.replace("Bearer ", "");

//   const expectedSecret =
//     process.env.delicia_cron_2026_secret || process.env.CRON_SECRET;

//   if (!expectedSecret || secret !== expectedSecret) {
//     return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
//   }

//   try {
//     const { data: branches, error: branchError } = await supabase
//       .from("client_branches")
//       .select(
//         `
//       branch_id:id,
//       client_id,
//       branch_name,
//       google_location_id,
//       google_maps_data_id,
//       ...clients!inner (
//         refresh_token
//       )
//     `
//       )
//       .eq("is_active", true)
//       .eq("clients.is_active", true)
//       .not("clients.refresh_token", "is", null);

//     if (branchError) {
//       throw new Error(`Supabase branches error: ${branchError.message}`);
//     }

//     let newlyAlertedCount = 0;
//     const debugLogs: string[] = [];
//     const clientTokenCache = new Map<string, string>();
//     const serpApiKey = process.env.SERP_API_KEY;
//     const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

//     for (const branch of branches ?? []) {
//       const { data: recipients } = await supabase
//         .from("alert_recipients")
//         .select("phone_number")
//         .eq("branch_id", branch.branch_id)
//         .eq("is_enabled", true);

//       if (!recipients || recipients.length === 0) {
//         debugLogs.push(`Branch ${branch.branch_id}: no enabled recipients`);
//         continue;
//       }

//       const phoneList = recipients.map((r) => r.phone_number);

//       let accessToken = clientTokenCache.get(branch.client_id);
//       if (!accessToken) {
//         accessToken = await getGoogleAccessToken(
//           process.env.GOOGLE_CLIENT_ID!,
//           process.env.GOOGLE_CLIENT_SECRET!,
//           branch.refresh_token
//         );
//         clientTokenCache.set(branch.client_id, accessToken);
//       }
//       const dataId = serpApiKey
//         ? await resolveAndCacheDataId(branch, serpApiKey)
//         : null;

//       const [gbpResult, serpResult] = await Promise.allSettled([
//         fetchGbpReviews(branch.google_location_id, accessToken),
//         dataId && serpApiKey
//           ? fetchPublicMapsReviews(dataId, serpApiKey)
//           : Promise.resolve([]),
//       ]);

//       const mergedById = new Map<string, NormalizedReview>();

//       if (serpResult.status === "fulfilled") {
//         for (const r of serpResult.value) {
//           mergedById.set(r.reviewId, r);
//         }
//         if (branch.google_maps_data_id && serpApiKey) {
//           debugLogs.push(
//             `Branch ${branch.branch_id}: SERP fetched ${serpResult.value.length} reviews`
//           );
//         }
//       } else {
//         debugLogs.push(
//           `Branch ${branch.branch_id}: SERP error (${serpResult.reason?.message})`
//         );
//       }

//       if (gbpResult.status === "fulfilled") {
//         for (const r of gbpResult.value) {
//           mergedById.set(r.reviewId, r);
//         }
//         debugLogs.push(
//           `Branch ${branch.branch_id}: GBP fetched ${gbpResult.value.length} reviews`
//         );
//       } else {
//         debugLogs.push(
//           `Branch ${branch.branch_id}: GBP error (${gbpResult.reason?.message})`
//         );
//       }
//       let loggedSample = 0;
//       for (const review of mergedById.values()) {
//         if (loggedSample < 3) {
//           debugLogs.push(
//             `Sample [${review.source}] id=${review.reviewId} rating=${
//               review.numericRating
//             } date=${new Date(review.timestampMs).toISOString()}`
//           );
//           loggedSample++;
//         }
//         if (review.numericRating !== "1" && review.numericRating !== "2") {
//           continue;
//         }

//         const isRecent = Date.now() - review.timestampMs < sevenDaysMs;
//         if (!isRecent) {
//           continue;
//         }

//         const { data: existingAlerts } = await supabase
//           .from("sent_alerts")
//           .select("recipient_phone")
//           .eq("google_review_id", review.reviewId)
//           .eq("status", "sent");

//         const alreadySentPhones = new Set(
//           (existingAlerts ?? []).map((a) => a.recipient_phone)
//         );

//         const safeParam1 = `${branch.branch_name || "Branch"} - ${
//           review.reviewerName
//         }`
//           .replace(/[\r\n\t]+/g, " ")
//           .trim()
//           .slice(0, 1000);

//         const safeReviewText = review.comment
//           .replace(/[\r\n\t]+/g, " ")
//           .replace(/\s{2,}/g, " ")
//           .trim()
//           .slice(0, 1000);

//         for (const phone of phoneList) {
//           const sanitizedPhone = phone.replace(/[^\d]/g, "");
//           if (!sanitizedPhone || alreadySentPhones.has(sanitizedPhone)) {
//             continue;
//           }

//           const whatsappRes = await fetch(
//             `https://${GRAPH_HOST}/v21.0/${process.env.META_PHONE_NUMBER_ID}/messages`,
//             {
//               method: "POST",
//               cache: "no-store",
//               headers: {
//                 Authorization: `Bearer ${process.env.META_PERMANENT_TOKEN}`,
//                 "Content-Type": "application/json",
//               },
//               body: JSON.stringify({
//                 messaging_product: "whatsapp",
//                 to: sanitizedPhone,
//                 type: "template",
//                 template: {
//                   name: "low_rating_alert",
//                   language: { code: "en" },
//                   components: [
//                     {
//                       type: "body",
//                       parameters: [
//                         { type: "text", text: safeParam1 },
//                         { type: "text", text: review.numericRating },
//                         { type: "text", text: safeReviewText },
//                       ],
//                     },
//                   ],
//                 },
//               }),
//             }
//           );

//           const whatsappData = await whatsappRes.json();

//           if (whatsappRes.ok) {
//             alreadySentPhones.add(sanitizedPhone);
//             newlyAlertedCount++;
//             debugLogs.push(
//               `Alerted ${sanitizedPhone} for ${review.reviewId} via ${review.source}`
//             );

//             const { error: insertError } = await supabase
//               .from("sent_alerts")
//               .insert({
//                 client_id: branch.client_id,
//                 branch_id: branch.branch_id,
//                 google_review_id: review.reviewId,
//                 reviewer_name: review.reviewerName,
//                 rating: Number(review.numericRating),
//                 review_comment: safeReviewText,
//                 recipient_phone: sanitizedPhone,
//                 meta_message_id: whatsappData.messages?.at(0)?.id || null,
//                 status: "sent",
//               });
//             if (insertError) {
//               console.error("Supabase insert error:", insertError.message);
//             }
//           } else {
//             console.error(
//               "Meta WhatsApp error:",
//               whatsappRes.status,
//               JSON.stringify(whatsappData)
//             );
//             debugLogs.push(
//               `Meta error ${whatsappRes.status}: ${JSON.stringify(
//                 whatsappData
//               )}`
//             );
//           }
//         }
//       }
//     }
//     return NextResponse.json({
//       success: true,
//       newlyAlertedCount,
//       checkedBranches: branches?.length ?? 0,
//       debugLogs,
//     });
//   } catch (error: any) {
//     console.error("Cron fallback error:", error);
//     return NextResponse.json({ error: error.message }, { status: 500 });
//   }
// }
import { NextResponse } from "next/server";
import { supabase } from "@/lib/db";

const REVIEWS_HOST = ["mybusiness", "googleapis", "com"].join(".");
const GRAPH_HOST = ["graph", "facebook", "com"].join(".");
const OAUTH_HOST = ["oauth2", "googleapis", "com"].join(".");
const SERP_HOST = ["serpapi", "com"].join(".");

const STAR_RATING_MAP: Record<string, string> = {
  ONE: "1",
  TWO: "2",
  THREE: "3",
  FOUR: "4",
  FIVE: "5",
};

interface NormalizedReview {
  source: "GBP_API" | "PUBLIC_MAPS_SERP";
  reviewId: string;
  reviewerName: string;
  numericRating: string;
  comment: string;
  timestampMs: number;
}

async function getGoogleAccessToken(
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<string> {
  const res = await fetch(`https://${OAUTH_HOST}/token`, {
    method: "POST",
    cache: "no-store",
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

async function fetchGbpReviews(
  googleLocationId: string,
  accessToken: string
): Promise<NormalizedReview[]> {
  const listUrl = `https://${REVIEWS_HOST}/v4/${googleLocationId}/reviews?pageSize=50&orderBy=updateTime%20desc`;
  const res = await fetch(listUrl, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GBP API ${res.status}: ${errText}`);
  }

  const data = await res.json();
  const reviews = Array.isArray(data.reviews) ? data.reviews : [];

  return reviews
    .map((review: any): NormalizedReview | null => {
      const reviewId = review.reviewId || review.name?.split("/reviews/").at(1);
      if (!reviewId) return null;

      const parsedGbpTime = new Date(
        review.updateTime || review.createTime || ""
      ).getTime();

      return {
        source: "GBP_API",
        reviewId,
        reviewerName: review.reviewer?.displayName || "Anonymous Customer",
        numericRating: STAR_RATING_MAP[review.starRating] || "0",
        comment: review.comment || "(No comment provided)",
        timestampMs: Number.isNaN(parsedGbpTime) ? Date.now() : parsedGbpTime,
      };
    })
    .filter((r: NormalizedReview | null): r is NormalizedReview => r !== null);
}

async function fetchPublicMapsReviews(
  dataId: string,
  serpApiKey: string
): Promise<NormalizedReview[]> {
  const params = new URLSearchParams({
    engine: "google_maps_reviews",
    data_id: dataId,
    sort_by: "newestFirst",
    api_key: serpApiKey,
  });

  const res = await fetch(`https://${SERP_HOST}/search.json?${params}`, {
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`SERP API ${res.status}: ${errText}`);
  }

  const data = await res.json();
  const reviews = Array.isArray(data.reviews) ? data.reviews : [];

  return reviews
    .map((review: any): NormalizedReview | null => {
      const reviewId = review.review_id;
      if (!reviewId) return null;

      const parsedTime = review.iso_date
        ? new Date(review.iso_date).getTime()
        : Date.now();

      return {
        source: "PUBLIC_MAPS_SERP",
        reviewId,
        reviewerName: review.user?.name || "Anonymous Customer",
        numericRating: String(Math.round(Number(review.rating || 0))),
        comment: review.snippet || review.text || "(No comment provided)",
        timestampMs: Number.isNaN(parsedTime) ? Date.now() : parsedTime,
      };
    })
    .filter((r: NormalizedReview | null): r is NormalizedReview => r !== null);
}

async function resolveAndCacheDataId(
  branch: {
    branch_id: number;
    branch_name: string;
    google_maps_data_id?: string | null;
  },
  serpApiKey: string
): Promise<string | null> {
  if (branch.google_maps_data_id) {
    return branch.google_maps_data_id;
  }

  const query = branch.branch_name.toLowerCase().includes("malappuram")
    ? branch.branch_name
    : `${branch.branch_name} Malappuram Kerala`;

  const params = new URLSearchParams({
    engine: "google_maps",
    q: query,
    api_key: serpApiKey,
  });

  const res = await fetch(`https://${SERP_HOST}/search.json?${params}`, {
    cache: "no-store",
  });
  if (!res.ok) return null;

  const data = await res.json();
  const foundDataId =
    data.place_results?.data_id || data.local_results?.[0]?.data_id || null;

  if (foundDataId) {
    await supabase
      .from("client_branches")
      .update({ google_maps_data_id: foundDataId })
      .eq("id", branch.branch_id);
  }

  return foundDataId;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const authHeader = request.headers.get("authorization");
  const secret =
    searchParams.get("secret") || authHeader?.replace("Bearer ", "");

  const expectedSecret =
    process.env.delicia_cron_2026_secret || process.env.CRON_SECRET;

  if (!expectedSecret || secret !== expectedSecret) {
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
        google_maps_data_id,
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
    const clientTokenCache = new Map<string, string>();
    const serpApiKey = process.env.SERP_API_KEY;
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const isSerpWindow = new Date().getMinutes() % 30 < 2;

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

      let accessToken = clientTokenCache.get(branch.client_id);
      if (!accessToken) {
        accessToken = await getGoogleAccessToken(
          process.env.GOOGLE_CLIENT_ID!,
          process.env.GOOGLE_CLIENT_SECRET!,
          branch.refresh_token
        );
        clientTokenCache.set(branch.client_id, accessToken);
      }

      const shouldRunSerp =
        Boolean(serpApiKey) && (!branch.google_maps_data_id || isSerpWindow);

      const dataId =
        shouldRunSerp && serpApiKey
          ? await resolveAndCacheDataId(branch, serpApiKey)
          : branch.google_maps_data_id;

      const [gbpResult, serpResult] = await Promise.allSettled([
        fetchGbpReviews(branch.google_location_id, accessToken),
        shouldRunSerp && dataId && serpApiKey
          ? fetchPublicMapsReviews(dataId, serpApiKey)
          : Promise.resolve([]),
      ]);

      const mergedById = new Map<string, NormalizedReview>();

      if (serpResult.status === "fulfilled") {
        for (const r of serpResult.value) {
          mergedById.set(r.reviewId, r);
        }
        if (shouldRunSerp && dataId) {
          debugLogs.push(
            `Branch ${branch.branch_id}: SERP fetched ${serpResult.value.length} reviews`
          );
        }
      } else {
        debugLogs.push(
          `Branch ${branch.branch_id}: SERP error (${serpResult.reason?.message})`
        );
      }

      if (gbpResult.status === "fulfilled") {
        for (const r of gbpResult.value) {
          mergedById.set(r.reviewId, r);
        }
        debugLogs.push(
          `Branch ${branch.branch_id}: GBP fetched ${gbpResult.value.length} reviews`
        );
      } else {
        debugLogs.push(
          `Branch ${branch.branch_id}: GBP error (${gbpResult.reason?.message})`
        );
      }

      for (const review of mergedById.values()) {
        if (review.numericRating !== "1" && review.numericRating !== "2") {
          continue;
        }

        const isRecent = Date.now() - review.timestampMs < sevenDaysMs;
        if (!isRecent) {
          continue;
        }

        const { data: existingAlerts } = await supabase
          .from("sent_alerts")
          .select("recipient_phone")
          .eq("google_review_id", review.reviewId)
          .eq("status", "sent");

        const alreadySentPhones = new Set(
          (existingAlerts ?? []).map((a) => a.recipient_phone)
        );

        const safeParam1 = `${branch.branch_name || "Branch"} - ${
          review.reviewerName
        }`
          .replace(/[\r\n\t]+/g, " ")
          .trim()
          .slice(0, 1000);

        const safeReviewText = review.comment
          .replace(/[\r\n\t]+/g, " ")
          .replace(/\s{2,}/g, " ")
          .trim()
          .slice(0, 1000);

        for (const phone of phoneList) {
          const sanitizedPhone = phone.replace(/[^\d]/g, "");
          if (!sanitizedPhone || alreadySentPhones.has(sanitizedPhone)) {
            continue;
          }

          const whatsappRes = await fetch(
            `https://${GRAPH_HOST}/v21.0/${process.env.META_PHONE_NUMBER_ID}/messages`,
            {
              method: "POST",
              cache: "no-store",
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
                        { type: "text", text: review.numericRating },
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
            alreadySentPhones.add(sanitizedPhone);
            newlyAlertedCount++;
            debugLogs.push(
              `Alerted ${sanitizedPhone} for ${review.reviewId} via ${review.source}`
            );
            const { error: insertError } = await supabase
              .from("sent_alerts")
              .insert({
                client_id: branch.client_id,
                branch_id: branch.branch_id,
                google_review_id: review.reviewId,
                reviewer_name: review.reviewerName,
                rating: Number(review.numericRating),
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
              `Meta error ${whatsappRes.status}: ${JSON.stringify(
                whatsappData
              )}`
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
