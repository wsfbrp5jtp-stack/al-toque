"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { STORE_CONFIG } from "@/data/menu";
import { latestActiveOrder, type MyOrder } from "@/lib/myOrders";
import { rpc } from "@/lib/supabase";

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

  // Estado del motorizado para mostrar "va en camino" en el botón
  const [live, setLive] = useState<{ status?: string; rider?: string; closed?: boolean } | null>(null);
  useEffect(() => {
    if (!order) return;
    let stop = false;
    const check = () =>
      rpc<{ delivery_status?: string; rider_name?: string; stores?: { status: string }[] } | null>("order_status", { p_token: order.token })
        .then(
          (d) =>
            !stop &&
            setLive(
              d
                ? {
                    status: d.delivery_status,
                    rider: d.rider_name,
                    // Cancelado o rechazado por todos los locales: ya no hay pedido activo
                    closed: (d.stores ?? []).length > 0 && (d.stores ?? []).every((s) => s.status === "rechazado"),
                  }
                : null,
            ),
        )
        .catch(() => null);
    check();
    const t = window.setInterval(check, 20000);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [order]);

  if (live?.status === "entregado" || live?.closed) return null;
  const moving = live?.status === "en_camino" || live?.status === "asignado";

  if (!order || path?.startsWith("/pedido") || path?.startsWith("/negocio") || path?.startsWith("/admin")) return null;
  return (
    <Link
      href={`/pedido?t=${order.token}`}
      className={`fixed bottom-24 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold text-white shadow-float ${
        moving ? "animate-pulse bg-emerald-600" : "bg-brand-ink"
      }`}
    >
      {moving
        ? `🛵 ${live?.status === "en_camino" ? "Tu pedido va en camino" : `${live?.rider || "Tu motorizado"} va a recogerlo`} · Ver mapa`
        : `🛵 Tu pedido #${STORE_CONFIG.orderPrefix}-${order.number} · Ver estado`}
    </Link>
  );
}
