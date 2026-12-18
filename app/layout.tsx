import type {Metadata} from "next";
import {Geist, Geist_Mono} from "next/font/google";
import Header from "./components/Header";
import Nav from "./components/Nav";
import "./globals.css";
import {createServerClient} from "@supabase/ssr";
import {cookies} from "next/headers";
import {AuthUIProvider, useAuthUI} from "@/app/context/AuthUIContext";

const geistSans = Geist({
    variable: "--font-geist-sans",
    subsets: ["latin"],
});

const geistMono = Geist_Mono({
    variable: "--font-geist-mono",
    subsets: ["latin"],
});

export const metadata: Metadata = {
    title: "SherReview",
    description: "Google Review Alert",
};

export default async function RootLayout({children}: LayoutProps<"/">) {
    let isLoggedIn: boolean = false;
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
        isLoggedIn = true;
    }

    const menuItems: any = [
        {name: "Dashboard", iconName: "LayoutDashboard"},
        // {name: "Branches", icon: Building2},
        // {name: "PhoneDirectory", icon: Phone},
        // {name: "Settings", icon: Settings},
    ];
    const color: string = "#6a0004";
    return (
        <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
            <body className="min-h-full flex flex-col">
                <div className="min-h-screen bg-gray-100 text-gray-800">
                    <AuthUIProvider>
                        <Header color={color} />
                        <div className="flex">
                            <Nav NavItems={menuItems} color={color} />
                            <main className="flex-1 min-w-0 p-6">{children}</main>
                        </div>
                    </AuthUIProvider>
                </div>
            </body>
        </html>
    );
}
