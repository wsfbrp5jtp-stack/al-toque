"use client";

import { useEffect, useState } from "react";
import type { Restaurant } from "@/data/menu";
import { isOpenNow } from "@/lib/utils";

/** Etiqueta "Abierto / Cerrado" calculada con la hora del teléfono. */
export default function OpenBadge({ restaurant }: { restaurant: Restaurant }) {
  const [open, setOpen] = useState<boolean | null>(null);

  useEffect(() => {
    setOpen(isOpenNow(restaurant));
    const t = setInterval(() => setOpen(isOpenNow(restaurant)), 60_000);
    return () => clearInterval(t);
  }, [restaurant]);

  if (open === null) return null;
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
        open ? "bg-emerald-100 text-emerald-800" : "bg-zinc-200 text-zinc-700"
      }`}
    >
      {open ? "Abierto" : "Cerrado"}
    </span>
  );
}
