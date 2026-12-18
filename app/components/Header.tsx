"use client";
import Link from "next/link";
import {useAuthUI} from "@/app/context/AuthUIContext";
import {Building2, UserRound, Menu} from "lucide-react";
import GoogleSyncButton from "./GoogleSyncButton";
export default function Header({color}: {color: string}) {
    const {sharedValue} = useAuthUI();
    const {isSyced} =useAuthUI();
    const isLogin: boolean = sharedValue === "login";
    return (
        <>
            {!isLogin ? (
                <header
                    style={{"--brand": color} as React.CSSProperties}
                    className="h-16 bg-white border-b border-b-[var(--brand)] flex items-center justify-between px-6"
                >
                    <div className="flex items-center gap-3">
                        <button className="p-2 hover:bg-gray-100 rounded-lg">
                            <Menu size={21} />
                        </button>

                        <div className="flex items-center gap-2">
                            <Building2 color={color} size={25} className="text-blue-700" />
                            <span className="font-bold text-lg">DELICIA ADMIN</span>
                        </div>
                    </div>
                    <div className="p-6">
                        {!isSyced && <GoogleSyncButton />}
                    </div>
                    <div className="flex items-center gap-3">
                        <span className="text-sm text-gray-600">Administrator</span>

                        <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center">
                            <UserRound size={19} color={color} />
                        </div>
                    </div>
                </header>
            ) : null}
        </>
    );
}
