import {Suspense} from "react";
import AddPopup from "./AddPopup";

type SearchParamsPromise = Promise<{[key: string]: string | string[] | undefined}>;

// Tiny Server Component wrapper that lives inside <Suspense>
export default async function AddPopupServerWrapper({
    searchParams,
    branches,
    color,
    clietId,
}: {
    searchParams: SearchParamsPromise;
    branches: any[];
    color: string;
    clietId: number; // use your actual Branch[] type
}) {
    const resolvedSearchParams = await searchParams;
    const isModalOpen = resolvedSearchParams.modal === "open";
    const contrycode = await fetch("https://cdn.jsdelivr.net/npm/country-codes-list@3/dist/countries.json");

    const parsedCountryCode = await contrycode.json();
    if (!isModalOpen) return null;

    // Renders your existing Client Component!
    return <AddPopup branches={branches} color={color} clietId={clietId} CountryCode={parsedCountryCode} />;
}
