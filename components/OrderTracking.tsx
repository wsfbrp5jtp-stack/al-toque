"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { STORE_CONFIG } from "@/data/menu";
import { rpc } from "@/lib/supabase";
import { money } from "@/lib/utils";
import { whatsappUrl } from "@/lib/whatsapp";
import { getMyOrders } from "@/lib/myOrders";
import OrderMap, { type MapPoint } from "@/components/OrderMap";
import { Card, LoadingScreen, Notice, PageTop, Spinner } from "@/components/ui";
import { orderPushSaved, subscribeOrderPush, type PushStatus } from "@/lib/orderAlerts";
import { useRestaurants } from "@/lib/data";
import { formatClock, useNow } from "@/lib/countdown";

/** Distancia en km entre dos puntos (línea recta) */
function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const PUSH_ERR: Record<Exclude<PushStatus, "activo">, string> = {
  bloqueado: "Las notificaciones están bloqueadas en este navegador. Actívalas en los ajustes de la página.",
  "no-soportado": "Este navegador no permite notificaciones. Deja esta página abierta para ver a tu motorizado.",
  "iphone-instalar": "En iPhone, primero agrega Al Toque a tu pantalla de inicio (Compartir → Agregar a inicio).",
  error: "No se pudo activar. Intenta de nuevo.",
};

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
  prep_minutes?: number | null;
  ready_by?: string | null;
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
  delivery_status?: "pendiente" | "asignado" | "en_camino" | "entregado";
  rider_name?: string;
  rider_phone?: string;
  rider_lat?: number | null;
  rider_lng?: number | null;
  rider_at?: string | null;
  stores: TrackStore[];
}

const POLL_MS = 8000;
const CANCEL_REASON = "Cancelado por el cliente";
const isCancelled = (s: { status: StoreStatus; reason?: string }) => s.status === "rechazado" && s.reason === CANCEL_REASON;
const POLL_LIVE_MS = 5000; // más seguido cuando la moto va en camino

function overall(d: TrackData) {
  const live = d.stores.filter((s) => s.status !== "rechazado");
  const rider = d.rider_name || "El motorizado";
  if (d.delivery_status === "entregado")
    return { key: "entregado", title: "✅ ¡Pedido entregado!", text: "Gracias por pedir en Al Toque. ¡Buen provecho!", tone: "bg-emerald-500 text-white", step: 4 };
  if (d.delivery_status === "en_camino")
    return { key: "en_camino", title: `🛵 ${rider} va en camino`, text: "Mira en el mapa por dónde viene tu pedido.", tone: "bg-emerald-100 text-emerald-900", step: 3 };
  if (d.delivery_status === "asignado")
    return { key: "asignado", title: `🛵 ${rider} va a recoger tu pedido`, text: "Apenas lo recoja, lo verás moverse en el mapa.", tone: "bg-emerald-100 text-emerald-900", step: 2 };
  if (d.stores.length === 0)
    return { key: "enviado", title: "Pedido enviado", text: "Lo recibimos por WhatsApp. Te confirmamos por ahí.", tone: "bg-brand-sand text-brand-ink", step: 1 };
  if (live.length === 0 && d.stores.every(isCancelled))
    return {
      key: "rechazado",
      title: "🚫 Pedido cancelado",
      text: "Cancelaste este pedido antes de que el local lo aceptara. No se te cobrará nada.",
      tone: "bg-zinc-100 text-zinc-800",
      step: 0,
    };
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
    return { key: "listo", title: "📦 ¡Tu pedido está listo!", text: "Estamos asignando un motorizado para llevarlo.", tone: "bg-emerald-100 text-emerald-900", step: 2 };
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
  const [pushOn, setPushOn] = useState(true);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState<string | null>(null);

  useEffect(() => {
    if (token) setPushOn(orderPushSaved(token));
  }, [token]);

  async function activatePush() {
    if (!token) return;
    setPushBusy(true);
    const st = await subscribeOrderPush(token);
    setPushBusy(false);
    if (st === "activo") {
      setPushOn(true);
      setPushMsg(null);
    } else setPushMsg(PUSH_ERR[st]);
  }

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
        const k = JSON.stringify([d.delivery_status, d.stores.map((s) => s.status)]);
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
    const live = data?.delivery_status === "en_camino" || data?.delivery_status === "asignado";
    const t = window.setInterval(load, live ? POLL_LIVE_MS : POLL_MS);
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, load, data?.delivery_status]);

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
    ...(d.rider_lat != null && d.rider_lng != null
      ? [{ kind: "moto" as const, lat: d.rider_lat, lng: d.rider_lng, label: `<b>${d.rider_name || "Motorizado"}</b>` }]
      : []),
  ];
  const seenAgo = d.rider_at ? Math.max(0, Math.round((Date.now() - new Date(d.rider_at).getTime()) / 1000)) : null;

  const steps = ["Enviado", "Recibido", "En camino", "Entregado"];
  const riderActive = d.delivery_status === "asignado" || d.delivery_status === "en_camino";
  const km =
    d.rider_lat != null && d.rider_lng != null && d.lat != null && d.lng != null
      ? distanceKm({ lat: d.rider_lat, lng: d.rider_lng }, { lat: d.lat, lng: d.lng })
      : null;
  // Moto en ciudad: ~20 km/h y un minuto para entregar
  const etaMin = km != null ? Math.max(1, Math.round((km / 20) * 60 + 1)) : null;
  const showPushCard = !pushOn && st.key !== "entregado" && st.key !== "rechazado";
  const showCountdown = st.key !== "entregado" && st.key !== "rechazado" && d.delivery_status !== "en_camino";

  return (
    <main className="page-enter space-y-3 px-4 pb-10 pt-4">
      <PageTop title={`Pedido ${code}`} />

      <div className={`rounded-2xl p-4 shadow-card transition ${st.tone} ${flash ? "scale-[1.02] ring-4 ring-brand-cocoa/40" : ""}`}>
        <p className="font-display text-xl font-extrabold">{st.title}</p>
        <p className="mt-1 text-sm">{st.text}</p>
      </div>

      {showCountdown && <PrepCountdown data={d} />}

      {canCancel(d) && <CancelOrder token={token} onDone={load} />}

      {showPushCard && (
        <Card className="space-y-2">
          <p className="font-bold">🔔 Avísame cuando salga mi pedido</p>
          <p className="text-sm text-brand-ink/70">
            Te llega una notificación cuando el motorizado lo recoja y cuando vaya en camino, con el mapa para verlo. Funciona
            aunque cierres esta página.
          </p>
          <button
            type="button"
            disabled={pushBusy}
            onClick={activatePush}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-brand-cocoa font-bold text-white active:scale-[0.99] disabled:opacity-60"
          >
            {pushBusy ? <Spinner /> : "🔔"} Activar avisos
          </button>
          {pushMsg && <p className="text-sm font-semibold text-red-700">{pushMsg}</p>}
        </Card>
      )}


      {(d.delivery_status === "asignado" || d.delivery_status === "en_camino") && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3 shadow-card">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-sand text-2xl">🛵</span>
            <div>
              <p className="font-bold leading-tight">{d.rider_name || "Tu motorizado"}</p>
              <p className="text-xs text-brand-ink/60">
                {seenAgo == null
                  ? "Esperando su ubicación…"
                  : seenAgo < 60
                    ? `Ubicación actualizada hace ${seenAgo} s`
                    : `Ubicación de hace ${Math.round(seenAgo / 60)} min`}
              </p>
              {d.delivery_status === "en_camino" && km != null && (
                <p className="mt-0.5 text-sm font-bold text-emerald-700">
                  📍 A {km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`} · llega en ~{etaMin} min
                </p>
              )}
            </div>
          </div>
          {d.rider_phone && (
            <a href={`tel:${d.rider_phone}`} className="rounded-full bg-emerald-500 px-4 py-2 text-sm font-bold text-white">
              Llamar
            </a>
          )}
        </div>
      )}

      <OrderMap points={points} height={riderActive ? 340 : 240} />
      {points.length > 0 && (
        <p className="text-center text-xs text-brand-ink/55">
          🛍️ Local · 🛵 Motorizado · 🏠 Tu casa ·{" "}
          {riderActive ? "La moto se mueve en vivo cada 5 segundos." : "El mapa se actualiza solo."}
        </p>
      )}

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

      {d.stores.map((s) => (
        <Card key={s.business_id}>
          <div className="mb-2 flex items-start justify-between gap-2">
            <p className="font-bold text-brand-ink">{s.name}</p>
            <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${isCancelled(s) ? "bg-zinc-200 text-zinc-700" : STORE_LABEL[s.status][1]}`}>
              {isCancelled(s) ? "Cancelado" : STORE_LABEL[s.status][0]}
            </span>
          </div>
          {s.status === "rechazado" && !isCancelled(s) && (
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

/**
 * Cuenta regresiva de la preparación: empieza cuando el local elige en qué tiempo
 * estará listo el plato. Si hay varios locales, cuenta hasta el más tardado.
 */
function PrepCountdown({ data }: { data: TrackData }) {
  const now = useNow(1000);
  const live = data.stores.filter((s) => s.status !== "rechazado");
  if (live.length === 0) return null;
  if (live.every((s) => s.status === "listo")) return null;

  const box = (title: string, text: string) => (
    <div className="rounded-2xl bg-white p-4 shadow-card">
      <p className="text-sm font-bold text-[#1D1D1F]">{title}</p>
      <p className="mt-1 text-xs text-[#1D1D1F]/60">{text}</p>
    </div>
  );
  if (live.every((s) => s.status === "nuevo"))
    return box("⏳ Esperando que el local acepte tu pedido…", "Cuando lo acepte y diga en qué tiempo estará listo, verás aquí la cuenta regresiva.");

  const timed = live.filter((s) => s.status !== "listo" && s.ready_by && s.prep_minutes);
  const pendingTime = live.some((s) => s.status !== "listo" && !s.ready_by);
  if (timed.length === 0)
    return box("👨‍🍳 Tu pedido fue aceptado", "El local está indicando en qué tiempo estará listo. En un momento empieza la cuenta regresiva.");

  const end = Math.max(...timed.map((s) => new Date(s.ready_by as string).getTime()));
  const start = Math.min(...timed.map((s) => new Date(s.ready_by as string).getTime() - (s.prep_minutes as number) * 60_000));
  const left = end - now;
  const late = left <= 0;
  const pct = Math.min(100, Math.max(0, ((now - start) / Math.max(1, end - start)) * 100));
  const at = new Date(end).toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit" });

  return (
    <div className={`rounded-2xl p-4 shadow-card ${late ? "bg-amber-50" : "bg-white"}`} role="timer" aria-live="off">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#1D1D1F]/60">{late ? "Ya casi está listo" : "Tu plato estará listo en"}</p>
          <p className={`font-display text-4xl font-extrabold tabular-nums ${late ? "text-amber-700" : "text-[#1D1D1F]"}`}>
            {late ? `+${formatClock(left)}` : formatClock(left)}
          </p>
        </div>
        <span aria-hidden="true" className="text-4xl">🍳</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#F1F1F3]">
        <div
          className={`h-full rounded-full transition-[width] duration-1000 ${late ? "bg-amber-500" : "bg-[#E30613]"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-[#1D1D1F]/60">
        {late
          ? "El local está terminando tu pedido. Sigue en marcha."
          : `Listo aprox. a las ${at}${live.length > 1 ? " (cuenta el local más tardado)" : ""}. Luego el motorizado lo lleva a tu casa.`}
        {pendingTime && !late ? " Otro local aún está indicando su tiempo." : ""}
      </p>
    </div>
  );
}

/** Se puede cancelar mientras ningún local haya aceptado y no haya motorizado. */
function canCancel(d: TrackData) {
  const live = d.stores.filter((s) => s.status !== "rechazado");
  return (d.delivery_status ?? "pendiente") === "pendiente" && live.length > 0 && live.every((s) => s.status === "nuevo");
}

function CancelOrder({ token, onDone }: { token: string; onDone: () => void }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function cancel() {
    setBusy(true);
    setErr(null);
    try {
      await rpc<boolean>("order_cancel", { p_token: token });
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "No se pudo cancelar. Intenta de nuevo.");
      onDone();
    } finally {
      setBusy(false);
      setAsk(false);
    }
  }

  return (
    <div className="rounded-2xl bg-white p-4 shadow-card">
      {ask ? (
        <>
          <p className="text-sm font-bold text-[#1D1D1F]">¿Seguro que quieres cancelar el pedido?</p>
          <p className="mt-1 text-xs text-[#1D1D1F]/60">El local todavía no lo acepta, así que no se te cobrará nada.</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => setAsk(false)}
              disabled={busy}
              className="h-11 flex-1 rounded-full bg-[#F1F1F3] text-sm font-bold text-[#1D1D1F]"
            >
              No, seguir esperando
            </button>
            <button
              type="button"
              onClick={cancel}
              disabled={busy}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-red-600 text-sm font-bold text-white disabled:opacity-60"
            >
              {busy ? <Spinner /> : null} Sí, cancelar
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setAsk(true)}
          className="h-11 w-full rounded-full border-2 border-red-200 text-sm font-bold text-red-700"
        >
          Cancelar pedido
        </button>
      )}
      {!ask && (
        <p className="mt-2 text-center text-xs text-[#1D1D1F]/55">Puedes cancelar solo hasta que el local acepte tu pedido.</p>
      )}
      {err && <p className="mt-2 text-center text-sm font-semibold text-red-700">{err}</p>}
    </div>
  );
}
