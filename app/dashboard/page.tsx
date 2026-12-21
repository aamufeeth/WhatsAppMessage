import Link from "next/link";
import {Plus, Search, Phone, Mail, Building2} from "lucide-react";
import {Suspense} from "react";
import {connection} from "next/server";
import SummaryCard from "@/app/components/sumaryCard";
import DataTable from "@/app/components/DataTable";
import BranchFilter from "@/app/components/BranchFilter";
import AddPopupServerWrapper from "@/app/components/AddPopupServerWrapper";
import {createServerClient} from "@supabase/ssr";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {getPhoneNumbers, getBranches, getMssageCount, filterBasedOnBranch} from "@/app/components/DataHandling";
import PublishValue from "@/app/components/PublishValue";

type PageProps = {
    searchParams: Promise<{[key: string]: string | string[] | undefined}>;
};

const color: string = "#6a0004";

function getRepeatedCounts<T extends Record<string, any>>(
    items: T[],
    key: keyof T,
    onlyRepeated: boolean = false
): Record<string, number> {
    const counts = new Map<string, number>();

    for (const item of items) {
        const val = String(item[key]);
        counts.set(val, (counts.get(val) ?? 0) + 1);
    }

    const result: Record<string, number> = {};
    for (const [val, count] of counts.entries()) {
        if (!onlyRepeated || count > 1) {
            result[val] = count;
        }
    }

    return result;
}

// Move dynamic data fetching into a component wrapped in <Suspense>
async function DashboardContent({searchParams}: PageProps) {
    const cookieStore = await cookies();
    let isSynced: boolean = false;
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
    const {data: client, error} = await supabase
    .from("clients")
    .select("id, business_name, is_active, email, refresh_token")
    .eq("user_id", user.id)
    .maybeSingle();
    if (!client) {
        redirect("/login");
    } else {
        if (client && !client?.is_active) {
            redirect(`/pending-approval`);
        }
        if (client.refresh_token) {
            isSynced = true;
        }
    }
    // if(client?.email==="shersoftware@gmail.com"){
    //     redirect(`/admin`);
    // }
    await connection();

    const [rawPhoneNumbers, rawBranches, messageCount] = await Promise.all([
        getPhoneNumbers(client.id),
        getBranches(client.id),
        getMssageCount(client.id),
    ]);
    const {branchId} = await searchParams;
    const selectedBranchId = branchId ? Number(branchId) : null;
    const phoneNumbers = selectedBranchId ? await filterBasedOnBranch(selectedBranchId) : rawPhoneNumbers;
    const branches = rawBranches ?? [];
    const duplicatesOnly = getRepeatedCounts(phoneNumbers ?? [], "phone_number", true);
    // Output: { "9876543210": 2 }

    // 3. Get total number of repeated entries (e.g. how many duplicate rows exist)
    const totalDuplicateRows = Object.values(duplicatesOnly).reduce((sum, count) => sum + (count - 1), 0);
    const phoneCount = phoneNumbers?.length ?? 0 - totalDuplicateRows;
    const branchCount = branches?.length;

    return (
        <>
            {/* SUMMARY CARDS */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <PublishValue value={isSynced} />
                <SummaryCard
                    title="Total Phone Numbers"
                    value={phoneCount ?? 0}
                    icon={<Phone color={color} size={22} />}
                    color={color}
                />

                <SummaryCard
                    title="Total 1 Star Review Alerts"
                    value={messageCount}
                    icon={<Mail color={color} size={22} />}
                    color={color}
                />

                <SummaryCard
                    title="Total Branches"
                    value={branchCount ?? 0}
                    icon={<Building2 color={color} size={22} />}
                    color={color}
                />
            </div>

            {/* SEARCH AND FILTER */}
            <div
                style={{"--brand": color} as React.CSSProperties}
                className="bg-white p-4 rounded-xl border border-[var(--brand)] mb-4 flex flex-wrap gap-3 justify-between"
            >
                <div className="relative flex-1 min-w-[220px]">
                    <Search size={18} className="absolute left-3 top-3 text-gray-400" />
                    <input
                        placeholder="Search phone, owner or branch..."
                        className="w-full border border-[var(--brand)] rounded-lg pl-10 pr-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-200"
                    />
                </div>

                {/* <select  onChange={(e) => filterBasedOnBranchView} className="border border-[var(--brand)] rounded-lg px-3 py-2 text-sm bg-white">
                    <option value="All">All Branches</option>
                    {branches?.map((branch: any) => (
                        <option key={branch.id} value={branch.id}>
                            {branch.branch_name}
                        </option>
                    ))}
                </select> */}
                <BranchFilter branches={branches} />
            </div>

            {/* PHONE DIRECTORY TABLE */}
            <div
                style={{"--brand": color} as React.CSSProperties}
                className="bg-white rounded-xl border border-[var(--brand)] overflow-hidden"
            >
                <div className="p-4 border-b border-b-[var(--brand)] flex justify-between">
                    <h2 className="font-semibold">Registered Numbers</h2>
                    <span className="text-sm text-gray-500">{phoneCount} records</span>
                </div>

                <div className="overflow-x-auto">
                    <DataTable
                        tableDataRaw={phoneNumbers ?? []}
                        branches={branches}
                        tableType="phoneno"
                        isTable={false}
                    />
                </div>
            </div>

            <AddPopupServerWrapper
                searchParams={searchParams}
                branches={branches ?? []}
                color={color}
                clietId={client.id}
            />
        </>
    );
}

export default function Home({searchParams}: PageProps) {
    return (
        <>
            <div
                style={{"--brand": color} as React.CSSProperties}
                className="flex flex-wrap justify-between items-center gap-4 mb-6"
            >
                <div>
                    <h1 className="text-2xl font-bold">Home</h1>
                    <p className="text-sm text-gray-500 mt-1">Manage phone numbers, owners and branch assignments</p>
                </div>

                <Link
                    href="?modal=open"
                    className="bg-[var(--brand,#6a0004)] hover:opacity-90 text-white px-5 py-2.5 rounded-lg flex items-center gap-2 text-sm"
                >
                    <Plus size={18} />
                    Add Phone
                </Link>
            </div>

            <Suspense fallback={<p>Loading dashboard...</p>}>
                <DashboardContent searchParams={searchParams} />
            </Suspense>
        </>
    );
}
