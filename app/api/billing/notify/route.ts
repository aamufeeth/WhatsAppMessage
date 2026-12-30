import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);
const META_API_VERSION = "v27.0";
const META_TOKEN = process.env.META_SYSTEM_KMGOLD_TOKEN!;
const PHONENO_IDS = [{ META_KMGOLD_PHONE_NUMBER_ID: "1597207223468395" }];
const ALLOWED_ORIGIN = '*';
const corsHeaders = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, x-api-key, Authorization',
};

// Handle Browser CORS Preflight Request
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders,
  });
}
function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 10 ? `91${digits}` : digits;
}
async function uploadFileToMeta(
  phoneNumberId: string,
  file: File
): Promise<string> {
  const metaForm = new FormData();
  metaForm.append("messaging_product", "whatsapp");
  metaForm.append("file", file, file?.name);
  metaForm.append("type", file?.type || "application/pdf");
  const res = await fetch(
    `https://facebook.com{META_API_VERSION}/${phoneNumberId}/media`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${META_TOKEN}`,
      },
      body: metaForm,
    }
  );

  const data = await res.json();
  if (!res.ok || !data?.id) {
    throw new Error(
      data?.error?.message || "Failed to upload file to Meta Media API"
    );
  }
  return data.id;
}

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
  const data = await res.json();
  if (!res.ok) {
    if (data?.error?.code === 131047) {
      throw new Error(
        "24_HOUR_WINDOW_CLOSED: Customer has not messaged this number in the last 24 hours."
      );
    }
    throw new Error(data?.error?.message || "Meta Graph API request failed");
  }
  return data;
}
export async function POST(req: NextRequest) {
  try {
    const apiKey = req.headers.get("x-api-key");
    if (
      process.env.BILLING_KMGOLD_API_SECRET &&
      apiKey !== process.env.BILLING_KMGOLD_API_SECRET
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }
    const formData = await req.formData();
    const client_id = formData.get("client_id")?.toString() || "";
    const customer_no = formData.get("customer_no")?.toString() || null;
    const customer_name = formData.get("customer_name")?.toString() || "";
    const customer_phone = formData.get("customer_phone")?.toString() || "";
    const message = formData.get("message")?.toString() || "";
    const pdfFile = formData.get("pdf_file") as File | null;
    const mediaFile = formData.get("media_file") as File | null;
    if (!client_id || !customer_name || !customer_phone || !message) {
      return NextResponse.json(
        {
          error:
            "Missing required fields: client_id, customer_name, customer_phone, message",
        },
        { status: 400, headers: corsHeaders }
      );
    }
    const cleanPhone = normalizePhone(customer_phone);
    const isPdfContains = Boolean(pdfFile && pdfFile.size > 0);
    const isMediaContains = Boolean(mediaFile && mediaFile.size > 0);
    const { data: client, error: clientError } = await supabase
      .from("message_clients")
      .select("id, is_active")
      .eq("id", client_id)
      .single();
    let waba_phone_number_id = PHONENO_IDS[0].META_KMGOLD_PHONE_NUMBER_ID;
    if (clientError || waba_phone_number_id) {
      return NextResponse.json(
        { error: "Client or WhatsApp number not found" },
        { status: 404, headers: corsHeaders }
      );
    }
    if (!client.is_active) {
      return NextResponse.json(
        { error: "Client account is inactive" },
        { status: 403, headers: corsHeaders }
      );
    }
    let { data: customer } = await supabase
      .from("client_customers")
      .select("id")
      .eq("client_id", client_id)
      .eq("customer_phone", cleanPhone)
      .maybeSingle();
    if (!customer) {
      const { data: newCustomer, error: insertError } = await supabase
        .from("client_customers")
        .insert({
          client_id,
          customer_no,
          customer_name,
          customer_phone: cleanPhone,
        })
        .select("id")
        .single();
      if (insertError || !newCustomer) {
        throw new Error(`Failed to insert customer: ${insertError?.message}`);
      }
      customer = newCustomer;
    }
    let primaryWamid: string | null = null;
    if (isPdfContains && pdfFile) {
      const pdfMediaId = await uploadFileToMeta(waba_phone_number_id, pdfFile);
      const pdfRes = await sendMetaMessage(waba_phone_number_id, {
        to: cleanPhone,
        type: "document",
        document: {
          id: pdfMediaId,
          filename: pdfFile.name || "Invoice.pdf",
          caption: message,
        },
      });
      primaryWamid = pdfRes?.messages?.[0]?.id || null;
      if (isMediaContains && mediaFile) {
        const extraMediaId = await uploadFileToMeta(
          waba_phone_number_id,
          mediaFile
        );
        const mediaType = mediaFile.type.startsWith("video/")
          ? "video"
          : "image";
        await sendMetaMessage(waba_phone_number_id, {
          to: cleanPhone,
          type: mediaType,
          [mediaType]: { id: extraMediaId },
        });
      }
    } else if (isMediaContains && mediaFile) {
      const mediaId = await uploadFileToMeta(waba_phone_number_id, mediaFile);
      const mediaType = mediaFile.type.startsWith("video/") ? "video" : "image";
      const mediaRes = await sendMetaMessage(waba_phone_number_id, {
        to: cleanPhone,
        type: mediaType,
        [mediaType]: {
          id: mediaId,
          caption: message,
        },
      });
      primaryWamid = mediaRes?.messages?.[0]?.id || null;
    } else {
      const textRes = await sendMetaMessage(waba_phone_number_id, {
        to: cleanPhone,
        type: "text",
        text: { body: message },
      });
      primaryWamid = textRes?.messages?.[0]?.id || null;
    }
    const { data: logEntry, error: logError } = await supabase
      .from("message_log")
      .insert({
        client_id,
        customer_id: customer.id,
        message,
        is_pdf_contains: isPdfContains,
        is_media_contains: isMediaContains,
        wamid: primaryWamid,
        delivery_status: "SENT",
      })
      .select("id")
      .single();
    if (logError) {
      throw new Error(`WhatsApp sent, but failed to log: ${logError.message}`);
    }
    return NextResponse.json(
      {
        success: true,
        customer_id: customer.id,
        message_log_id: logEntry.id,
        wamid: primaryWamid,
      },
      { status: 200, headers: corsHeaders }
    );
  } catch (err: unknown) {
    const errorMessage =
      err instanceof Error ? err.message : "Internal Server Error";
    const isWindowClosed = errorMessage.startsWith("24_HOUR_WINDOW_CLOSED");
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: isWindowClosed ? 422 : 500, headers: corsHeaders }
    );
  }
}
