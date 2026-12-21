import React from "react";
import DeleteButton from "./DeleteButton";
import {getPhoneNumbers} from "./DataHandling";
import {Key} from "lucide-react";
import {json} from "stream/consumers";
import {content} from "googleapis/build/src/apis/content";

interface DataTableProps {
    tableDataRaw?: Record<string, any>[];
    branches?: any[];
    tableType?: string;
    isTable?: boolean;
}

interface Branch {
    id: number;
    branch_name: string;
    phone_number?: string;
}

interface MergedRecipient {
    id: number;
    name: string;
    branches: Branch[];
    ids: string[]; // Holds associated phone numbers
    recipient_ids?: number[]; // Optional: if a recipient has multiple row IDs across branches
}

function getUniqueRecipientsWithBranches(recipients: any[], branches: Branch[]): MergedRecipient[] {
    const branchMap = new Map<string, Branch>();
    for (const branch of branches) {
        branchMap.set(String(branch.id), branch);
    }

    const grouped = new Map<
        string,
        { id: number; name: string; branches: Branch[]; ids: string[]; recipient_ids: number[] }
    >();

    for (const recipient of recipients) {
        // 1. Define the unique key here
        const key = recipient.phone_number || recipient.recipient_name;

        // 2. Use `key` instead of `recipient.recipient_name`
        const existing = grouped.get(key) ?? {
            id: recipient.id,
            name: recipient.recipient_name,
            branches: [] as Branch[],
            ids: [] as string[],
            recipient_ids: [] as number[],
        };

        const matchedBranch = branchMap.get(String(recipient.branch_id));

        if (matchedBranch && !existing.branches.some((b) => b.id === matchedBranch.id)) {
            existing.branches.push(matchedBranch);
        }

        if (recipient.phone_number && !existing.ids.includes(recipient.phone_number)) {
            existing.ids.push(recipient.phone_number);
        }

        if (recipient.id !== undefined && !existing.recipient_ids.includes(recipient.id)) {
            existing.recipient_ids.push(recipient.id);
        }

        // 3. Save back to the map using `key`
        grouped.set(key, existing);
    }

    // 4. Return `data.name` so the table displays the recipient's name
    return Array.from(grouped.values()).map((data) => ({
        id: data.id,
        name: data.name,
        branches: data.branches,
        ids: data.ids,
        recipient_ids: data.recipient_ids,
    }));
}


export default async function DataTable({tableDataRaw = [], branches = [], tableType, isTable}: DataTableProps) {
    let tableData = tableDataRaw;
    const excludedPhoneKeys = ["id", "client_id", "is_enabled", "created_at"];
    const visiblePhoneKeys =
        tableData.length > 0 ? Object.keys(tableData[0]).filter((key) => !excludedPhoneKeys.includes(key)) : [];
    const result = getUniqueRecipientsWithBranches(tableDataRaw, branches);
    console.log(result);
    return (
        <>
            {isTable ? (
                <table className="w-full text-sm text-left">
                    <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                        <tr>
                            {tableType == "phoneno" &&
                                visiblePhoneKeys.map((key) => (
                                    <th className="px-5 py-4" key={key}>
                                        {key}
                                    </th>
                                ))}
                            <th className="px-5 py-4 text-center">Actions</th>
                        </tr>
                    </thead>

                    <tbody className="divide-y">
                        {tableData?.map((record: any, index) => (
                            <tr key={record.id} className="hover:bg-gray-50">
                                <td className="px-5 py-4">
                                    <span className="bg-gray-100 px-3 py-1 rounded-full text-xs">
                                        {record.branch_id}
                                    </span>
                                </td>

                                <td className="px-5 py-4">
                                    <div className="font-medium">{record.recipient_name || "Not assigned"}</div>
                                </td>

                                <td className="px-5 py-4 font-medium whitespace-nowrap">
                                    {record.phone_number[index]}
                                </td>

                                <td className="px-5 py-4">
                                    <div className="flex justify-center gap-2">
                                        <DeleteButton id={record.id} />
                                    </div>
                                </td>
                            </tr>
                        ))}

                        {tableData?.length === 0 && (
                            <tr>
                                <td colSpan={5} className="text-center py-12 text-gray-400">
                                    No phone numbers found.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6">
                    {result?.map((record: any, index: number) => (
                        <div
                            key={record.name ?? index}
                            className="rounded-xl border border-gray-200/80 bg-white shadow-md transition-shadow hover:shadow-lg"
                        >
                            {/* Card Header */}
                            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
                                <h3 className="text-base font-semibold text-gray-900">{record.name} - {record.id}</h3>
                                <span className="text-xs font-medium uppercase text-gray-500"><DeleteButton id={record.id} /></span>
                            </div>

                            {/* Key-Value Details */}
                            <dl className="divide-y divide-gray-200">
                                <div className="px-6 py-4 sm:grid sm:grid-cols-3 sm:gap-4">
                                    <dt className="text-sm font-medium text-gray-500">Recipient Name</dt>
                                    <dd className="mt-1 text-sm text-gray-900 sm:col-span-2 sm:mt-0">{record.name}</dd>
                                </div>

                                <div className="px-6 py-4 sm:grid sm:grid-cols-3 sm:gap-4">
                                    <dt className="text-sm font-medium text-gray-500">Phone Number</dt>
                                    <dd className="mt-1 text-sm text-gray-900 sm:col-span-2 sm:mt-0">
                                        {record.ids[0] ?? "—"}
                                    </dd>
                                </div>

                                {/* <div className="px-6 py-4 sm:grid sm:grid-cols-3 sm:gap-4">
                                <dt className="text-sm font-medium text-gray-500">Status</dt>
                                <dd className="mt-1 text-sm sm:col-span-2 sm:mt-0">
                                    {is_active}
                                    <span className="inline-flex items-center rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-600/20">
                                        Enabled
                                    </span>
                                </dd>
                            </div> */}

                                <div className="px-6 py-4 sm:grid sm:grid-cols-3 sm:gap-4">
                                    <dt className="text-sm font-medium text-gray-500">Assigned Branches</dt>
                                    <dd className="mt-1 text-sm text-gray-900 sm:col-span-2 sm:mt-0">
                                        <ul className="space-y-1">
                                            {record?.branches?.map((branch: any) => (
                                                <li key={branch.id}>{branch.branch_name}</li>
                                            ))}
                                        </ul>
                                    </dd>
                                </div>
                            </dl>
                        </div>
                    ))}
                </div>
            )}
        </>
    );
}
