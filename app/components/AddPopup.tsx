"use client";
import {useActionState, useState} from "react";
import {useRouter} from "next/navigation";
import {SaveData} from "./DataHandling";
import Link from "next/link";
import FormField from "./FormField";
import {X} from "lucide-react";

type ModalHandlerProps = {
    branches: string[];
    color:string;
    clietId:any;
    CountryCode: any[]
};

export default function AddPopup({clietId, branches, color, CountryCode}: ModalHandlerProps) {
    let editingId = 0;
    let error = null;
    const router = useRouter();
    const [state, formAction, isPending] = useActionState(SaveData, null);

    const goBack = () => {
        router.back();
        setTimeout(() => {
            router.refresh();
        }, 500);
    };

    

    return (
        <div style={{ "--brand": color } as React.CSSProperties} className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl w-full max-w-xl shadow-xl">
                <div className="p-5 border-b flex justify-between items-center">
                    <div>
                        <h2 className="text-lg font-bold">
                            {editingId !== 0 ? "Edit Phone Details" : "Add New Phone Number"}
                        </h2>

                        <p className="text-xs text-gray-500 mt-1">Enter phone and owner information</p>
                    </div>

                    <Link href="?" scroll={false}>
                        <X size={20} />
                    </Link>
                </div>
                <form action={formAction}>
                    <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                        <input type="hidden" name="clietId" value={clietId}/>
                        <FormField label="Phone Number *">
                            <select name="c-code" className="input-field border border-[var(--brand)] rounded-lg p-2 py-2.5 mr-1 w-[50px] border-2">
                                {CountryCode.map((country:any) => (
                                    <option value={country?.countryCallingCode}>{country?.countryCode} - {country?.countryCallingCode}</option>
                                ))}
                            </select>

                            <input name="phone" placeholder=" XXXXX XXXXX" className="input-field border border-[var(--brand)] rounded-lg p-2 w-[200px] border-2" />
                        </FormField>

                        <FormField label="Manager Name *">
                            <input name="manager" placeholder="Enter owner name" className="input-field border border-[var(--brand)] rounded-lg p-2 min-w-[250px] border-2" />
                        </FormField>

                        <FormField label="Email Address">
                            <input type="email" name="email" placeholder="owner@company.com" className="input-field border border-[var(--brand)] rounded-lg p-2 min-w-[250px] border-2" />
                        </FormField>

                        <FormField label="Assign Branch Office *">
                            <select className="input-field border border-[var(--brand)] rounded-lg p-2 min-w-[250px] border-2" name="branch">
                                {branches.map((branch:any) => (
                                    <option key={branch.id} value={branch.id}>
                                        {branch.branch_name}
                                    </option>
                                ))}
                            </select>
                        </FormField>
                    </div>

                    {error && <p className="text-red-600 text-sm px-5">{error}</p>}

                    <div className="p-5 border-t flex justify-end gap-3">
                        <button className="px-4 py-2 border rounded-lg text-sm">Cancel</button>

                        <button
                            onClick={() => goBack()}
                            className="px-5 py-2 bg-[var(--brand)] hover:bg-[var(--brand)] text-white rounded-lg text-sm"
                        >
                            Save Details
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
