"use client";

import {useState} from "react";
import {useRouter} from "next/navigation";

export interface TenantRow {
    id: number;
    business_name: string | null;
    email: string | null;
    role: string;
    is_active: boolean;
    google_account_id: string | null;
    refresh_token: string | null;
    created_at?: string;
    branch_count: number;
}

export interface MessageRow {
    id: number;
    google_review_id: string;
    reviewer_name: string;
    review_comment: string;
    recipient_phone: string;
}

type TabKey = "clients" | "messages";

export default function Tab({tenants, messages}: {tenants: TenantRow[]; messages: MessageRow[]}) {
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<TabKey>("clients");
    const [search, setSearch] = useState("");
    const [loadingId, setLoadingId] = useState<number | null>(null);

    const tabs: {key: TabKey; label: string; count: number}[] = [
        {key: "clients", label: "Clients", count: tenants.length},
        {key: "messages", label: "Messages", count: messages.length},
    ];

    const handleStatusChange = async (clientId: number, status:boolean) => {
        try {
            setLoadingId(clientId);
            const res = await fetch("/api/admin/tenants", {
                method: "PATCH",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({clientId, is_active: status}),
            });

            if (!res.ok) {
                const data = await res.json();
                alert(data.error || "Failed to update tenant status");
                return;
            }

            router.refresh();
        } finally {
            setLoadingId(null);
        }
    };

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex flex-wrap gap-2">
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setActiveTab(tab.key)}
                                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition flex items-center gap-2 ${
                                    isActive ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                                }`}
                            >
                                <span>{tab.label}</span>
                                <span
                                    className={`text-xs px-1.5 py-0.5 rounded-full ${
                                        isActive ? "bg-white/20 text-white" : "bg-white text-gray-700"
                                    }`}
                                >
                                    {tab.count}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search business or email..."
                    className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-gray-900 sm:w-64"
                />
            </div>
            <div className="overflow-x-auto">
                {activeTab === "clients" ? (
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-50 border-b border-gray-200 text-xs uppercase text-gray-500">
                                <th className="py-3 px-4">Tenant / Business</th>
                                <th className="py-3 px-4">Google Profile</th>
                                <th className="py-3 px-4">Branches</th>
                                <th className="py-3 px-4">Status</th>
                                <th className="py-3 px-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 text-sm">
                            {tenants.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-8 text-center text-gray-400">
                                        No tenants found in this tab.
                                    </td>
                                </tr>
                            ) : (
                                tenants.map((tenant) => {
                                    const isUpdating = loadingId === tenant.id;
                                    const isConnected = Boolean(tenant.refresh_token);

                                    return (
                                        <tr key={tenant.id} className="hover:bg-gray-50/70">
                                            <td className="py-3.5 px-4">
                                                <div className="font-medium text-gray-900">
                                                    {tenant.business_name || "Unnamed Business"}
                                                </div>
                                                <div className="text-xs text-gray-500">
                                                    {tenant.email || "No email"}
                                                </div>
                                            </td>

                                            <td className="py-3.5 px-4">
                                                {isConnected ? (
                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                        Connected
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                                                        Not Linked
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-4 text-gray-700">{tenant.branch_count}</td>

                                            <td className="py-3.5 px-4">
                                                <span
                                                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${
                                                        tenant.is_active
                                                            ? "bg-blue-50 text-blue-700 border border-blue-200"
                                                            : "bg-gray-100 text-gray-700 border border-gray-200"
                                                    }`}
                                                >
                                                    {tenant.is_active ? "Active" : "Inactive"}
                                                </span>
                                            </td>
                                            <td className="py-3.5 px-4 text-right space-x-2">
                                                {tenant.role === "super_admin" ? (
                                                    <span className="text-xs text-gray-400 font-medium">
                                                        Super Admin
                                                    </span>
                                                ) : (
                                                    <>
                                                        {!tenant.is_active && (
                                                            <button
                                                                type="button"
                                                                disabled={isUpdating}
                                                                onClick={() => handleStatusChange(tenant.id, true)}
                                                                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                                                            >
                                                                {isUpdating ? "Saving..." : "Approve"}
                                                            </button>
                                                        )}
                                                    </>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                ) : (
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-50 border-b border-gray-200 text-xs uppercase text-gray-500">
                                <th className="py-3 px-4">Google Review Id</th>
                                <th className="py-3 px-4">Reviewer Name</th>
                                <th className="py-3 px-4">Review Comment</th>
                                <th className="py-3 px-4">Recipient Phone</th>
                                <th className="py-3 px-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 text-sm">
                            {messages.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-8 text-center text-gray-400">
                                        No tenants found in this tab.
                                    </td>
                                </tr>
                            ) : (
                                messages.map((message) => {
                                    return (
                                        <tr key={message.id} className="hover:bg-gray-50/70">
                                            <td className="py-3.5 px-4">
                                                {message.google_review_id || "No Google Review Id"}
                                            </td>
                                            <td className="py-3.5 px-4">
                                                {message.reviewer_name || "No Reviewer Name"}
                                            </td>
                                            <td className="py-3.5 px-4">
                                                {message.review_comment || "No Review Comment"}
                                            </td>
                                            <td className="py-3.5 px-4">
                                                {message.recipient_phone || "No Recipient Phone"}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
