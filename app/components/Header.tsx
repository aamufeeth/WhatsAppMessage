"use client";
import Link from "next/link";
import {createBrowserClient} from "@supabase/ssr";
import {useRouter} from "next/navigation";
import {useState} from "react";
import {useAuthUI} from "@/app/context/AuthUIContext";
import {Building2, UserRound, Menu} from "lucide-react";
import GoogleSyncButton from "./GoogleSyncButton";
export default function Header({color}: {color: string}) {
    const {sharedValue} = useAuthUI();
    const {isSyced} = useAuthUI();
    const isLogin: boolean = sharedValue === "login";
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const handleLogout = async () => {
        setLoading(true);
        const supabase = createBrowserClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        );

        await supabase.auth.signOut();
        router.push("/login");
        router.refresh(); // Forces middleware and Server Components to re-check cookies
    };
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
                    <div className="p-6">{!isSyced && <GoogleSyncButton />}</div>
                    <div className="flex items-center gap-3">
                        <span onClick={handleLogout} className="text-sm text-gray-600">
                            {loading ? "Logging out..." : "Logout"}
                        </span>

                        <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center">
                            <UserRound size={19} color={color} />
                        </div>
                    </div>
                </header>
            ) : null}
        </>
    );
}
