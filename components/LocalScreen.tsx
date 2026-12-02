"use client";

import { useEffect, useState } from "react";
import RestaurantScreen from "@/components/RestaurantScreen";
import { LoadingScreen } from "@/components/ui";

/** Página de un local: /local?id=<id del local>. */
export default function LocalScreen() {
  const [id, setId] = useState<string | null>(null);

  useEffect(() => {
    setId(new URLSearchParams(window.location.search).get("id") ?? "");
  }, []);

  if (id === null) return <LoadingScreen />;
  return <RestaurantScreen id={id} />;
}
