"use client";

import { useEffect } from "react";
import {useAuthUI} from "@/app/context/AuthUIContext";

export default function PublishValue({ value }: { value: boolean }) {
  const {setIsSyced} = useAuthUI();

  useEffect(() => {
    setIsSyced(value);
  }, [value, setIsSyced]);
  return null; // Renders nothing visually
}
