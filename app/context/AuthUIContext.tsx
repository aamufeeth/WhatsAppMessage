"use client";
import {createContext, useContext, useState, ReactNode} from "react";

interface AuthUIContextType {
    sharedValue: string;
    isSyced: boolean
    setSharedValue: (val: string) => void;
    setIsSyced: (val: boolean) => void;
}

const AuthUIContext = createContext<AuthUIContextType | undefined>(undefined);

export function AuthUIProvider({children}: {children: ReactNode}) {
    const [sharedValue, setSharedValue] = useState<string>("");
    const[isSyced, setIsSyced] = useState<boolean>(false);

    return <AuthUIContext.Provider value={{sharedValue, isSyced, setSharedValue, setIsSyced}}>{children}</AuthUIContext.Provider>;
}

export function useAuthUI() {
    const context = useContext(AuthUIContext);
    if (!context) {
        throw new Error("useAuthUI must be used inside AuthUIProvider");
    }
    return context;
}
