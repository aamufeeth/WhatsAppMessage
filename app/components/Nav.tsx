import Link from "next/link";
interface NavItem {
    name: string;
    icon: React.ComponentType<{ size?: number, color?: string }>;

}
export default function Nav({NavItems, color}: {NavItems: NavItem[], color:string}) {
    const size = 19;
    return (
        <aside style={{ "--brand": color } as React.CSSProperties} className="w-60 min-h-[calc(100vh-64px)] bg-white border-r  border-r-[var(--brand)] p-4 shrink-0">
            <p className="text-xs font-semibold text-gray-400 mb-4">MAIN MENU</p>
            <nav className="space-y-2">
                {NavItems.map((item) => {
                    const Icon = item.icon;

                    return (
                        <Link href={item.name === "Home" || "Dashboard" ? '/' : (item.name).toLocaleLowerCase()}
                            key={item.name}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm transition`}
                        >
                            <Icon size={size} color={color} />
                            {item.name}
                        </Link>
                    );
                })}
            </nav>
        </aside>
    );
}
