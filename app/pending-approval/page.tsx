import {createServerClient} from "@supabase/ssr";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";

export default async function PendingApproval() {
    const cookieStore = await cookies();
    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll: () => cookieStore.getAll(),
            },
        }
    );
    const {
        data: {user},
    } = await supabase.auth.getUser();

    if (!user) {
        redirect("/login");
    }
    const {data: client} = await supabase
    .from("clients")
    .select("business_name, approval_status, is_active")
    .eq("user_id", user.id)
    .single();
    if (client?.is_active) {
        redirect("/dashboard");
    }
    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
            <div className="max-w-md w-full bg-white rounded-2xl border p-8 text-center space-y-4">
                <h1 className="text-xl font-bold text-gray-900">Approval Pending</h1>
                <p className="text-xl text-gray-600">
                    Congratulations! 🎉, Team <strong>{client?.business_name || user.email}</strong>, your account
                    request is currently under review. You'll receive an activation email from <strong className="text-[#1da1f2]">SherSoft</strong> shortly to unlock full
                    dashboard access once approved.
                </p>
            </div>
        </div>
    );
}
