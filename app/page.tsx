"use server";
import Link from "next/link";
import {
    LayoutDashboard,
    Building2,
    Phone,
    Settings,
    Plus,
    Search,
    Pencil,
    Trash2,
    UserRound,
    X,
    Eye,
    Menu,
    Mail,
    Briefcase,
    MapPin,
    Users,
} from "lucide-react";

import {Suspense} from "react";
import SummaryCard from "./components/sumaryCard";
import DataTable from "./components/DataTable";
import AddPopupServerWrapper from "./components/AddPopupServerWrapper";
import {getPhoneNumbers, getBranches, getMssageCount} from "./components/DataHandling";

type PageProps = {
    searchParams: Promise<{[key: string]: string | string[] | undefined}>;
};

let phoneCount: number;
let messageCount: number;
let branchCount: number;

async function AlertRecipientsList() {
    const result = await getPhoneNumbers();
    const rows = [...result];
    phoneCount = rows.length;
    return <DataTable tableData={rows} tableType="phoneno" />;
}

async function getBranch() {
    const result = await getBranches();
    const rows = [...result];
    branchCount = rows.length;
    return rows;
}

messageCount = await getMssageCount();

const branches = await getBranch();

const color: string = "#6a0004";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Home({searchParams}: PageProps) {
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

            {/* SUMMARY CARDS */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <SummaryCard
                    title="Total Phone Numbers"
                    value={phoneCount}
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
                    value={branchCount}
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
                        // value={search}
                        // onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search phone, owner or branch..."
                        className="w-full border border-[var(--brand)] rounded-lg pl-10 pr-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-200"
                    />
                </div>

                <select
                    // value={filter}
                    // onChange={(e) => setFilter(e.target.value)}
                    className="border border-[var(--brand)] rounded-lg px-3 py-2 text-sm bg-white"
                >
                    <option value="All">All Branches</option>

                    {branches?.map((branch: any) => (
                        <option key={branch.id} value={branch.id}>
                            {branch.name}
                        </option>
                    ))}
                </select>
            </div>

            {/* PHONE DIRECTORY TABLE */}
            <div
                style={{"--brand": color} as React.CSSProperties}
                className="bg-white rounded-xl border border-[var(--brand)] overflow-hidden"
            >
                <div className="p-4 border-b border-b-[var(--brand)] flex justify-between">
                    <h2 className="font-semibold">Registered Numbers</h2>

                    <span className="text-sm text-gray-500">1 records</span>
                </div>

                <div className="overflow-x-auto">
                    <Suspense fallback={<p>Loading recipients...</p>}>
                        <AlertRecipientsList />
                    </Suspense>
                </div>
            </div>

            <Suspense fallback={null}>
                <AddPopupServerWrapper searchParams={searchParams} branches={branches} color={color} />
            </Suspense>
        </>
    );
}
