"use server";

import {supabase} from "@/lib/db";
import {revalidatePath} from "next/cache";
import {redirect} from "next/navigation";

type ActionState = {
    error?: string;
    message?: string;
    success?: boolean;
} | null;

function formatWhatsAppNumber(phone: string, cCode: string): string {
    const digits = phone.replace(/\D/g, "");
    const cCodeF = cCode.replace(/\D/g, "");
    if (digits.length === 10) {
        return `${cCodeF}${digits}`;
    }
    if (digits.length === 11 && digits.startsWith("0")) {
        return `${cCodeF}${digits.slice(1)}`;
    }
    return digits;
}

export async function getClientId(useId: string) {
    const {data, error} = await supabase.from("clients").select("id").eq("user_id", useId);
    return data ?? 0;
}

export async function getBranches(clientId: any) {
    const {data, error} = await supabase.from("client_branches").select("*").eq("client_id", clientId);

    if (error) {
        console.error("Failed to fetch branches:", error);
        return [];
    }

    return data ?? [];
}

export async function getPhoneNumbers(clientId: any) {
    const {data, error} = await supabase.from("alert_recipients").select("*").eq("client_id", clientId);

    if (error) {
        console.error("Failed to fetch phone numbers:", error);
        return [];
    }

    return data ?? [];
}

export async function SaveData(prevState: ActionState, formData: FormData): Promise<ActionState> {
    const clientId = (formData.get("clietId") as string)?.trim();
    const Ccode = (formData.get("c-code") as string)?.trim();
    const manager = (formData.get("manager") as string)?.trim();
    const phone = formatWhatsAppNumber((formData.get("phone") as string)?.trim(), Ccode);
    const email = (formData.get("email") as string)?.trim();
    const branch = (formData.get("branch") as string)?.trim();

    if (!manager || !phone || !(phone.length === 12) || !email || !branch || !Ccode) {
        console.log({success: false, message: "All fields are required."});
    }

    try {
        const {error} = await supabase.from("alert_recipients").insert({
            client_id: clientId,
            recipient_name: manager,
            phone_number: phone,
            is_enabled: true,
            branch_id: branch,
        });
        revalidatePath("/");
        redirect("/");
    } catch (error: any) {
        return {success: false, message: "Failed to save manager. Check that the branch code exists."};
    }
}

export async function DeleteItem(id: number): Promise<void> {
    if (!id) return;
    try {
        // await sql`DELETE FROM alert_recipients WHERE id = ${id}`;
        const {error} = await supabase.from("alert_recipients").delete().eq("id", id);
    } catch (error) {
        console.error("Failed to delete item:", error);
        throw new Error(error instanceof Error ? error.message : "Unknown database error");
    }

    revalidatePath("/");
    redirect("/");
}

export async function getMssageCount(clientId: any) {
    // const result = await sql`SELECT COUNT(*)::int AS count FROM sent_alerts`;
    const {count, error} = await supabase
    .from("sent_alerts")
    .select("*", {count: "exact", head: true})
    .eq("client_id", clientId);

    return count ?? 0;
}

export async function getClients() {
    const {data, error} = await supabase
    .from("clients")
    .select(
        `
    id,
    business_name,
    email,
    role,
    is_active,
    google_account_id,
    refresh_token,
    created_at,
    client_branches(count)
  `
    )
    .order("created_at", {ascending: false});

    // Flatten `client_branches: [{ count: 4 }]` into a clean `branch_count: 4` number
    const formattedClients = (data ?? []).map((client: any) => ({
        id: client.id,
        business_name: client.business_name,
        email: client.email,
        role: client.role,
        is_active: client.is_active,
        google_account_id: client.google_account_id,
        refresh_token: client.refresh_token,
        created_at: client.created_at,
        branch_count: client.client_branches?.[0]?.count ?? 0,
    }));
    return formattedClients;
}

export async function getMessages() {
    const {data, error} = await supabase
    .from("sent_alerts")
    .select(
        `
    id,
    google_review_id,
    reviewer_name,
    review_comment,
    recipient_phone
  `
    )
    .order("sent_at", {ascending: false});
    const formattedMessages = (data ?? []).map((message: any) => ({
        id: message.id,
        google_review_id: message.google_review_id,
        reviewer_name: message.reviewer_name,
        review_comment: message.review_comment,
        recipient_phone: message.recipient_phone,
    }));
    return formattedMessages;
}

export async function filterBasedOnBranch(branchId: number) {
    const {data, error} = await supabase
    .from("alert_recipients")
    .select("*") // Or specify columns: 'id, branch_name, google_location_id'
    .eq("client_id", branchId);

    if (error) {
        console.error("Error fetching branches:", error.message);
    }

    return data;
}
