"use client";

import Link from "next/link";
import {useAuthUI} from "@/app/context/AuthUIContext";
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
interface NavItem {
    name: string;
    iconName: string;
}
export default function Nav({NavItems, color}: {NavItems: NavItem[]; color: string}) {
    const size = 19;
    const {sharedValue} = useAuthUI();
    const ICON_MAP: Record<string, React.ElementType> = {
        LayoutDashboard: LayoutDashboard,
    };
    const isLogin: boolean = sharedValue === "login";
    return (
        <>
            {!isLogin ? (
                <aside
                    style={{"--brand": color} as React.CSSProperties}
                    className="w-60 min-h-[calc(100vh-64px)] bg-white border-r  border-r-[var(--brand)] p-4 shrink-0"
                >
                    <p className="text-xs font-semibold text-gray-400 mb-4">MAIN MENU</p>
                    <nav className="space-y-2">
                        {NavItems.map((item) => {
                            const IconComponent = ICON_MAP[item.iconName];
                            return (
                                <Link
                                    href={item.name === "Home" || "Dashboard" ? "/" : item.name.toLocaleLowerCase()}
                                    key={item.name}
                                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm transition`}
                                >
                                    {item.iconName && <IconComponent size={size} color={color} />}
                                    {item.name}
                                </Link>
                            );
                        })}
                    </nav>
                </aside>
            ) : null}
        </>
    );
}
