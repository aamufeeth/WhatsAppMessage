import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const META_API_VERSION = "v27.0";
const META_TOKEN = process.env.META_SYSTEM_KMGOLD_TOKEN!;
const HUB_PHONE_NUMBER_ID = process.env.META_KMGOLD_PHONE_NUMBER_ID!;
const WEBHOOK_VERIFY_TOKEN = process.env.META_WEBHOOK_VERIFY_TOKEN!;

async function sendMetaMessage(
  phoneNumberId: string,
  payload: Record<string, unknown>
) {
  const res = await fetch(
    `https://facebook.com{META_API_VERSION}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${META_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        ...payload,
      }),
    }
  );
  return res.json();
}
async function relayMediaBetweenNumbers(
  sourceMediaId: string,
  targetPhoneNumberId: string,
  fallbackFilename?: string
): Promise<{ mediaId: string; mimeType: string }> {
  // 1. Get temporary media download URL from Meta
  const metaInfoRes = await fetch(
    `https://facebook.com{META_API_VERSION}/${sourceMediaId}`,
    { headers: { Authorization: `Bearer ${META_TOKEN}` } }
  );
  const metaInfo = await metaInfoRes.json();
  if (!metaInfo?.url) throw new Error("Failed to fetch media URL from Meta");
  const fileRes = await fetch(metaInfo.url, {
    headers: { Authorization: `Bearer ${META_TOKEN}` },
  });
  const arrayBuffer = await fileRes.arrayBuffer();
  const mimeType = metaInfo.mime_type || "application/octet-stream";
  const blob = new Blob([arrayBuffer], { type: mimeType });

  // 3. Re-upload to target phone number ID
  const formData = new FormData();
  formData.append("messaging_product", "whatsapp");
  formData.append("file", blob, fallbackFilename || "attachment");
  formData.append("type", mimeType);
  const uploadRes = await fetch(
    `https://facebook.com{META_API_VERSION}/${targetPhoneNumberId}/media`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${META_TOKEN}` },
      body: formData,
    }
  );
  const uploadData = await uploadRes.json();
  if (!uploadData?.id)
    throw new Error("Failed to re-upload media to target number");

  return { mediaId: uploadData.id, mimeType };
}
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === WEBHOOK_VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const value = body?.entry?.[0]?.changes?.[0]?.value;
    const message = value?.messages?.[0];
    if (!message) {
      return NextResponse.json({ status: "ignored" }, { status: 200 });
    }
    const receivingPhoneNoId: string = value.metadata.phone_number_id;
    const senderPhone: string = message.from; // e.g., '919876543210'
    const senderProfileName: string =
      value.contacts?.[0]?.profile?.name || senderPhone;
    const msgType: string = message.type;
    if (receivingPhoneNoId === HUB_PHONE_NUMBER_ID) {
      const repliedToWamid = message?.context?.id;
      if (!repliedToWamid) {
        await sendMetaMessage(HUB_PHONE_NUMBER_ID, {
          to: senderPhone,
          type: "text",
          text: {
            body: "⚠️ Please swipe right (reply) on a specific customer message bubble so we know which customer to send your reply to.",
          },
        });
        return NextResponse.json({ status: "no_context" }, { status: 200 });
      }
      const { data: route } = await supabase
        .from("message_routes")
        .select(
          `
          client_id,
          customer_id,
          clients ( phone_no_id ),
          client_customers ( customer_phone )
        `
        )
        .eq("forwarded_wamid", repliedToWamid)
        .single();
      if (!route) {
        await sendMetaMessage(HUB_PHONE_NUMBER_ID, {
          to: senderPhone,
          type: "text",
          text: {
            body: "❌ Could not find the customer thread for that message.",
          },
        });
        return NextResponse.json(
          { status: "route_not_found" },
          { status: 200 }
        );
      }
      const clientBrandPhoneId = (
        route.clients as unknown as { phone_no_id: string }
      )?.phone_no_id;
      const customerPhone = (
        route.client_customers as unknown as { customer_phone: string }
      )?.customer_phone;
      let replyText = "";
      let isPdf = false;
      let isMedia = false;
      if (msgType === "text") {
        replyText = message.text.body;
        await sendMetaMessage(clientBrandPhoneId, {
          to: customerPhone,
          type: "text",
          text: { body: replyText },
        });
      } else if (msgType === "document") {
        isPdf = true;
        replyText =
          message.document.caption || message.document.filename || "Document";
        const { mediaId } = await relayMediaBetweenNumbers(
          message.document.id,
          clientBrandPhoneId,
          message.document.filename
        );
        await sendMetaMessage(clientBrandPhoneId, {
          to: customerPhone,
          type: "document",
          document: {
            id: mediaId,
            filename: message.document.filename || "Attachment.pdf",
            ...(message.document.caption
              ? { caption: message.document.caption }
              : {}),
          },
        });
      } else if (
        msgType === "image" ||
        msgType === "video" ||
        msgType === "audio"
      ) {
        isMedia = true;
        const mediaObj = message[msgType];
        replyText = mediaObj.caption || `[${msgType.toUpperCase()}]`;
        const { mediaId } = await relayMediaBetweenNumbers(
          mediaObj.id,
          clientBrandPhoneId
        );
        await sendMetaMessage(clientBrandPhoneId, {
          to: customerPhone,
          type: msgType,
          [msgType]: {
            id: mediaId,
            ...(mediaObj.caption && msgType !== "audio"
              ? { caption: mediaObj.caption }
              : {}),
          },
        });
      }
      await supabase.from("message_log").insert({
        client_id: route.client_id,
        customer_id: route.customer_id,
        message: `[OUTBOUND REPLY] ${replyText}`,
        is_pdf_contains: isPdf,
        is_media_contains: isMedia,
        delivery_status: "SENT",
      });
      await sendMetaMessage(HUB_PHONE_NUMBER_ID, {
        to: senderPhone,
        type: "reaction",
        reaction: { message_id: message.id, emoji: "✅" },
      });
      return NextResponse.json(
        { status: "replied_to_customer" },
        { status: 200 }
      );
    }
    const { data: client } = await supabase
      .from("message_clients")
      .select("id, business_name, client_personal_whatsapp, is_active")
      .eq("phone_no_id", receivingPhoneNoId)
      .single();
    if (!client || !client.is_active || !client.client_personal_whatsapp) {
      return NextResponse.json(
        { status: "client_unconfigured" },
        { status: 200 }
      );
    }
    let { data: customer } = await supabase
      .from("client_customers")
      .select("id, customer_name")
      .eq("client_id", client.id)
      .eq("customer_phone", senderPhone)
      .single();
    if (!customer) {
      const { data: newCust } = await supabase
        .from("client_customers")
        .insert({
          client_id: client.id,
          customer_name: senderProfileName,
          customer_phone: senderPhone,
        })
        .select("id, customer_name")
        .single();
      customer = newCust;
    }
    if (!customer)
      return NextResponse.json(
        { status: "customer_db_error" },
        { status: 200 }
      );
    const displayName = customer.customer_name || senderProfileName;
    const headerBanner = `🏪 *${client.business_name} — New Message*\n👤 *${displayName}* (+${senderPhone})`;
    const footerHint = `\n\n↩️ _Swipe right on this message to reply_`;
    let forwardedRes;
    let loggedText = "";
    let isPdf = false;
    let isMedia = false;
    if (msgType === "text") {
      loggedText = message.text.body;
      forwardedRes = await sendMetaMessage(HUB_PHONE_NUMBER_ID, {
        to: client.client_personal_whatsapp,
        type: "text",
        text: { body: `${headerBanner}\n💬 "${loggedText}"${footerHint}` },
      });
    } else if (msgType === "document") {
      isPdf = true;
      loggedText =
        message.document.caption || message.document.filename || "Document";
      const { mediaId } = await relayMediaBetweenNumbers(
        message.document.id,
        HUB_PHONE_NUMBER_ID,
        message.document.filename
      );
      forwardedRes = await sendMetaMessage(HUB_PHONE_NUMBER_ID, {
        to: client.client_personal_whatsapp,
        type: "document",
        document: {
          id: mediaId,
          filename: message.document.filename || "Customer_File.pdf",
          caption: `${headerBanner}\n📄 ${loggedText}${footerHint}`,
        },
      });
    } else if (
      msgType === "image" ||
      msgType === "video" ||
      msgType === "audio"
    ) {
      isMedia = true;
      const mediaObj = message[msgType];
      loggedText = mediaObj.caption || [msgType.toUpperCase()];
      const { mediaId } = await relayMediaBetweenNumbers(
        mediaObj.id,
        HUB_PHONE_NUMBER_ID
      );
      forwardedRes = await sendMetaMessage(HUB_PHONE_NUMBER_ID, {
        to: client.client_personal_whatsapp,
        type: msgType,
        [msgType]: {
          id: mediaId,
          ...(msgType !== "audio"
            ? { caption: `${headerBanner}\n💬 ${loggedText}${footerHint}` }
            : {}),
        },
      });
      if (msgType === "audio") {
        forwardedRes = await sendMetaMessage(HUB_PHONE_NUMBER_ID, {
          to: client.client_personal_whatsapp,
          type: "text",
          text: {
            body: `${headerBanner}\n🎤 Voice note sent above${footerHint}`,
          },
        });
      }
    }
    const forwardedWamid = forwardedRes?.messages?.[0]?.id;
    if (forwardedWamid) {
      await supabase.from("message_routes").insert({
        client_id: client.id,
        customer_id: customer.id,
        forwarded_wamid: forwardedWamid,
      });
    }
    await supabase.from("message_log").insert({
      client_id: client.id,
      customer_id: customer.id,
      message: `[INBOUND] ${loggedText}`,
      is_pdf_contains: isPdf,
      is_media_contains: isMedia,
      wamid: message.id,
      delivery_status: "RECEIVED",
    });
    return NextResponse.json(
      { status: "forwarded_to_client" },
      { status: 200 }
    );
  } catch (err) {
    console.error("[WhatsApp Webhook Error]:", err);
    return NextResponse.json({ status: "error_handled" }, { status: 200 });
  }
}
