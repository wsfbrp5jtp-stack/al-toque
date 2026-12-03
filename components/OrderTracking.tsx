"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { STORE_CONFIG } from "@/data/menu";
import { rpc } from "@/lib/supabase";
import { money } from "@/lib/utils";
import { whatsappUrl } from "@/lib/whatsapp";
import { getMyOrders } from "@/lib/myOrders";
import OrderMap, { type MapPoint } from "@/components/OrderMap";
import { Card, LoadingScreen, Notice, PageTop } from "@/components/ui";

type StoreStatus = "nuevo" | "recibido" | "listo" | "rechazado";

interface TrackStore {
  business_id: string;
  name: string;
  status: StoreStatus;
  reason: string;
  lat: number | null;
  lng: number | null;
  items: { name: string; quantity: number; price: number }[];
  subtotal: number;
  updated_at: string;
}

interface TrackData {
  number: number;
  created_at: string;
  customer_name: string;
  total: number;
  lat: number | null;
  lng: number | null;
  address: string;
  zone: string;
  stores: TrackStore[];
}

const POLL_MS = 8000;

function overall(d: TrackData) {
  const live = d.stores.filter((s) => s.status !== "rechazado");
  if (d.stores.length === 0)
    return { key: "enviado", title: "Pedido enviado", text: "Lo recibimos por WhatsApp. Te confirmamos por ahí.", tone: "bg-brand-sand text-brand-ink", step: 1 };
  if (live.length === 0)
    return {
      key: "rechazado",
      title: "❌ Pedido rechazado",
      text: "El local no pudo aceptar tu pedido. Escríbenos y te ayudamos a pedir en otro lado.",
      tone: "bg-red-100 text-red-800",
      step: 0,
    };
  if (live.some((s) => s.status === "nuevo"))
    return { key: "esperando", title: "⏳ Esperando que el local lo acepte", text: "Te avisamos aquí apenas lo reciban.", tone: "bg-amber-100 text-amber-900", step: 1 };
  if (live.every((s) => s.status === "listo"))
    return { key: "listo", title: "🛵 ¡Listo! Va en camino", text: "El motorizado lleva tu pedido a tu casa.", tone: "bg-emerald-100 text-emerald-900", step: 3 };
  return { key: "recibido", title: "✅ Pedido recibido", text: "El local aceptó tu pedido y lo está preparando.", tone: "bg-emerald-100 text-emerald-900", step: 2 };
}

const STORE_LABEL: Record<StoreStatus, [string, string]> = {
  nuevo: ["Esperando confirmación", "bg-amber-100 text-amber-900"],
  recibido: ["Recibido · preparando", "bg-emerald-100 text-emerald-900"],
  listo: ["Listo para el motorizado", "bg-emerald-500 text-white"],
  rechazado: ["Rechazado", "bg-red-100 text-red-800"],
};

export default function OrderTracking() {
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<TrackData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const lastKey = useRef<string | null>(null);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t");
    setToken(t ?? (getMyOrders()[0]?.token || ""));
  }, []);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const d = await rpc<TrackData | null>("order_status", { p_token: token });
      if (!d) {
        setError("No encontramos este pedido.");
      } else {
        setData(d);
        setError(null);
        // Aviso cuando cambia el estado (vibra y resalta)
        const k = JSON.stringify(d.stores.map((s) => s.status));
        if (lastKey.current && lastKey.current !== k) {
          setFlash(true);
          setTimeout(() => setFlash(false), 2500);
          try {
            navigator.vibrate?.([200, 100, 200]);
          } catch {
            /* nada */
          }
        }
        lastKey.current = k;
      }
    } catch {
      setError("No se pudo cargar el estado. Revisa tu internet.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (token === null) return;
    if (!token) {
      setLoading(false);
      return;
    }
    load();
    const t = window.setInterval(load, POLL_MS);
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [token, load]);

  if (token === null || (loading && !data)) return <LoadingScreen text="Buscando tu pedido…" />;

  if (!token || (!data && error))
    return (
      <main className="page-enter px-4 pb-8 pt-4">
        <PageTop title="Mi pedido" />
        <Notice tone={token ? "error" : "info"}>{error ?? "Todavía no has hecho ningún pedido desde este teléfono."}</Notice>
        <Link href="/" className="mt-4 flex h-12 items-center justify-center rounded-full bg-brand-cocoa font-bold text-white">
          Ir a pedir
        </Link>
      </main>
    );

  const d = data!;
  const st = overall(d);
  const code = `#${STORE_CONFIG.orderPrefix}-${d.number}`;

  const points: MapPoint[] = [
    ...d.stores
      .filter((s) => s.lat != null && s.lng != null)
      .map((s) => ({
        kind: "tienda" as const,
        lat: s.lat!,
        lng: s.lng!,
        label: `<b>${s.name}</b><br>${STORE_LABEL[s.status][0]}`,
        done: s.status === "listo",
        rejected: s.status === "rechazado",
      })),
    ...(d.lat != null && d.lng != null
      ? [{ kind: "casa" as const, lat: d.lat, lng: d.lng, label: `<b>Tu entrega</b><br>${d.address || d.zone}` }]
      : []),
  ];

  const steps = ["Enviado", "Recibido", "En camino"];

  return (
    <main className="page-enter space-y-3 px-4 pb-10 pt-4">
      <PageTop title={`Pedido ${code}`} />

      <div className={`rounded-2xl p-4 shadow-card transition ${st.tone} ${flash ? "scale-[1.02] ring-4 ring-brand-cocoa/40" : ""}`}>
        <p className="font-display text-xl font-extrabold">{st.title}</p>
        <p className="mt-1 text-sm">{st.text}</p>
      </div>

      {st.key !== "rechazado" && (
        <ol className="flex items-center gap-1" aria-label="Avance del pedido">
          {steps.map((label, i) => {
            const done = st.step >= i + 1;
            return (
              <li key={label} className="flex flex-1 flex-col items-center gap-1">
                <span className={`h-2 w-full rounded-full ${done ? "bg-brand-cocoa" : "bg-brand-sand"}`} />
                <span className={`text-xs font-bold ${done ? "text-brand-cocoa" : "text-brand-ink/40"}`}>{label}</span>
              </li>
            );
          })}
        </ol>
      )}

      <OrderMap points={points} />
      {points.length > 0 && (
        <p className="text-center text-xs text-brand-ink/55">🛍️ Local · 🏠 Tu casa · El mapa se actualiza solo.</p>
      )}

      {d.stores.map((s) => (
        <Card key={s.business_id}>
          <div className="mb-2 flex items-start justify-between gap-2">
            <p className="font-bold text-brand-ink">{s.name}</p>
            <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${STORE_LABEL[s.status][1]}`}>
              {STORE_LABEL[s.status][0]}
            </span>
          </div>
          {s.status === "rechazado" && (
            <p className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">
              Motivo: {s.reason || "el local no puede atenderlo ahora."}
            </p>
          )}
          <ul className="space-y-1 text-sm">
            {s.items.map((i, k) => (
              <li key={k} className="flex justify-between gap-2">
                <span>
                  <b>{i.quantity}×</b> {i.name}
                </span>
                <span className="text-brand-ink/60">{money(Number(i.price) * Number(i.quantity))}</span>
              </li>
            ))}
          </ul>
        </Card>
      ))}

      <Card className="space-y-1 text-sm">
        <p>
          <b>Entrega:</b> {d.address} {d.zone && `(${d.zone})`}
        </p>
        <p>
          <b>Total:</b> {money(Number(d.total))}
        </p>
      </Card>

      <a
        href={whatsappUrl(`Hola, consulto por mi pedido ${code}.`)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-12 items-center justify-center gap-2 rounded-full bg-[#25D366] font-bold text-white shadow-card"
      >
        Escribir por WhatsApp
      </a>
      <Link href="/" className="block text-center text-sm font-bold text-brand-cocoa underline">
        Volver al inicio
      </Link>
    </main>
  );
}
