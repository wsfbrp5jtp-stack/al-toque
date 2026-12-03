"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { STORE_CONFIG } from "@/data/menu";
import { latestActiveOrder, type MyOrder } from "@/lib/myOrders";

/** Botón flotante "Ver mi pedido #PED-105" durante 12 horas después de pedir. */
export default function ActiveOrderChip() {
  const path = usePathname();
  const [order, setOrder] = useState<MyOrder | null>(null);

  useEffect(() => {
    const read = () => setOrder(latestActiveOrder());
    read();
    window.addEventListener("altoque-pedidos", read);
    return () => window.removeEventListener("altoque-pedidos", read);
  }, [path]);

  if (!order || path?.startsWith("/pedido") || path?.startsWith("/negocio") || path?.startsWith("/admin")) return null;
  return (
    <Link
      href={`/pedido?t=${order.token}`}
      className="fixed bottom-24 left-1/2 z-40 whitespace-nowrap flex -translate-x-1/2 items-center gap-2 rounded-full bg-brand-ink px-4 py-2 text-sm font-bold text-white shadow-float"
    >
      🛵 Tu pedido #{STORE_CONFIG.orderPrefix}-{order.number} · Ver estado
    </Link>
  );
}
