"use client";

import { useEffect } from "react";
import { getClientCookie, setClientCookie } from "@/lib/cookies";

export default function RegionCookieSync({ region }: { region: string }) {
  useEffect(() => {
    if (getClientCookie("store_region") !== region) {
      setClientCookie("store_region", region);
    }
  }, [region]);

  return null;
}