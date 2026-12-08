"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { STORE_CONFIG } from "@/data/menu";
import { useAuth } from "@/context/AuthContext";
import { friendlyError, rpc } from "@/lib/supabase";
import { money } from "@/lib/utils";
import { whatsappUrl } from "@/lib/whatsapp";
import { playOrderSound, riderPushActive, subscribeRiderPush, unlockAlerts, type PushStatus } from "@/lib/orderAlerts";
import { callFunction } from "@/lib/supabase";
import OrderMap, { type MapPoint } from "@/components/OrderMap";
import ReadyCountdown from "@/components/ReadyCountdown";
import Toast from "@/components/Toast";
import { Card, LoadingScreen, Notice, PageTop, SecondaryButton, Spinner } from "@/components/ui";

interface RiderStore {
  business_id: string;
  name: string;
  phone: string;
  status: "nuevo" | "recibido" | "listo" | "rechazado";
  lat: number | null;
  lng: number | null;
  items: { name: string; quantity: number }[];
  subtotal: number;
  /** Minutos en que el local dijo que estará listo, y la hora en que debe estarlo. */
  prep_minutes?: number | null;
  ready_by?: string | null;
}

interface RiderOrder {
  number: number;
  created_at: string;
  customer_name: string;
  total: number;
  lat: number | null;
  lng: number | null;
  address: string;
  zone: string;
  payment: string;
  delivery_status: "pendiente" | "asignado" | "en_camino" | "entregado";
  stores: RiderStore[];
}

interface RiderData {
  available: RiderOrder[];
  mine: RiderOrder[];
  done_today: number;
}

const POLL_MS = 8000;
const SEND_EVERY_MS = 10000;

/** Estado de cada local, como lo ve el motorizado */
function storeBadge(status: RiderStore["status"]): [string, string] {
  if (status === "listo") return ["Listo para recoger", "bg-emerald-500 text-white"];
  if (status === "recibido") return ["Preparando", "bg-amber-100 text-amber-900"];
  return ["Esperando al local", "bg-zinc-200 text-zinc-700"];
}

const PUSH_MSG: Record<Exclude<PushStatus, "activo">, string> = {
  bloqueado: "Las notificaciones están bloqueadas. Actívalas en los ajustes del navegador para esta página.",
  "no-soportado": "Este navegador no permite notificaciones. Usa Chrome en Android.",
  "iphone-instalar": "En iPhone: toca Compartir → «Agregar a pantalla de inicio» y abre Al Toque desde ese ícono.",
  error: "No se pudo activar. Intenta de nuevo.",
};

const code = (n: number) => `#${STORE_CONFIG.orderPrefix}-${n}`;
const directions = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
const searchMap = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

export default function RiderPanel() {
  const auth = useAuth();
  const [data, setData] = useState<RiderData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const [pushOn, setPushOn] = useState<boolean | null>(null);
  const [pushMsg, setPushMsg] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const seenAvailable = useRef<Set<number> | null>(null);
  const lastSent = useRef(0);

  const allowed = auth.profile?.role === "admin" || (auth.profile?.role === "motorizado" && auth.profile.rider_approved);

  const load = useCallback(async () => {
    try {
      const d = await rpc<RiderData>("rider_orders");
      setData(d);
      setError(null);
      // Aviso cuando aparece un pedido nuevo para tomar
      const ids = new Set(d.available.map((o) => o.number));
      if (seenAvailable.current && d.available.some((o) => !seenAvailable.current!.has(o.number))) {
        playOrderSound();
        setToast("🛵 ¡Hay un pedido nuevo para entregar!");
      }
      seenAvailable.current = ids;
    } catch (e) {
      setError(friendlyError(e));
    }
  }, []);

  useEffect(() => {
    if (!allowed) return;
    riderPushActive().then(setPushOn);
  }, [allowed]);

  async function activatePush() {
    setPushBusy(true);
    setSoundOn(await unlockAlerts());
    const st = await subscribeRiderPush();
    setPushBusy(false);
    if (st === "activo") {
      setPushOn(true);
      setPushMsg(null);
      callFunction("pedido-push", { rider_test: true }).catch(() => null);
      setToast("🔔 Listo: te llegarán los pedidos aunque cierres la página.");
    } else {
      setPushMsg(PUSH_MSG[st]);
    }
  }

  useEffect(() => {
    if (!allowed) return;
    load();
    const t = window.setInterval(load, POLL_MS);
    return () => window.clearInterval(t);
  }, [allowed, load]);

  const active = (data?.mine.length ?? 0) > 0;

  // GPS en vivo mientras tenga entregas activas
  useEffect(() => {
    if (!allowed || !active || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        setMe(pos);
        setGpsError(null);
        const now = Date.now();
        if (now - lastSent.current >= SEND_EVERY_MS) {
          lastSent.current = now;
          rpc("rider_location", { p_lat: pos.lat, p_lng: pos.lng }).catch(() => null);
        }
      },
      () => setGpsError("Activa el GPS y da permiso de ubicación para que el cliente vea dónde vas."),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [allowed, active]);

  // Mantener la pantalla encendida mientras entrega
  useEffect(() => {
    if (!active) return;
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const get = () => nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => null);
    get();
    const onVis = () => document.visibilityState === "visible" && get();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      lock?.release().catch(() => null);
    };
  }, [active]);

  async function take(o: RiderOrder) {
    setBusy(o.number);
    try {
      const ok = await rpc<boolean>("rider_take", { p_number: o.number });
      // Avisar al cliente que ya tiene motorizado
      if (ok) callFunction("pedido-push", { status_update: o.number }).catch(() => null);
      setToast(ok ? `Pedido ${code(o.number)} es tuyo. ¡Ve a recogerlo!` : "Otro motorizado lo tomó primero.");
      await load();
    } catch (e) {
      setToast(friendlyError(e));
    } finally {
      setBusy(null);
    }
  }

  async function setStatus(o: RiderOrder, status: "pendiente" | "en_camino" | "entregado") {
    if (status === "pendiente" && !window.confirm("¿Soltar este pedido para que lo tome otro motorizado?")) return;
    setBusy(o.number);
    try {
      await rpc<boolean>("rider_set_status", { p_number: o.number, p_status: status });
      // Avisar al cliente: va en camino / entregado
      if (status !== "pendiente") callFunction("pedido-push", { status_update: o.number }).catch(() => null);
      setToast(
        status === "en_camino" ? "¡En camino! El cliente ya ve dónde vas." : status === "entregado" ? "✅ ¡Entregado! Buen trabajo." : "Pedido liberado",
      );
      await load();
    } catch (e) {
      setToast(friendlyError(e));
    } finally {
      setBusy(null);
    }
  }

  if (!auth.ready) return <LoadingScreen />;
  if (!auth.session)
    return (
      <main className="page-enter px-4 pb-8 pt-4">
        <PageTop title="Motorizados" />
        <Card className="space-y-3">
          <p className="text-brand-ink/75">Entra con tu cuenta de motorizado. ¿No tienes? Regístrate eligiendo «Motorizado».</p>
          <Link href="/entrar" className="flex h-12 items-center justify-center rounded-full bg-brand-cocoa font-bold text-white">
            Entrar o registrarme
          </Link>
        </Card>
      </main>
    );
  if (!allowed)
    return (
      <main className="page-enter px-4 pb-8 pt-4">
        <PageTop title="Motorizados" back="/cuenta" />
        <Notice tone="warn">
          {auth.profile?.role === "motorizado"
            ? "Tu cuenta de motorizado está en revisión. Te avisamos por WhatsApp cuando te aprobemos."
            : "Esta sección es solo para motorizados de Al Toque."}
        </Notice>
        <a
          href={whatsappUrl(`Hola, soy ${auth.profile?.full_name ?? ""} y me registré como motorizado en Al Toque.`)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex h-12 items-center justify-center rounded-full bg-[#25D366] font-bold text-white"
        >
          Escribir a Al Toque
        </a>
      </main>
    );

  return (
    <main className="page-enter space-y-4 px-4 pb-10 pt-4">
      <PageTop title="🛵 Motorizado" back="/cuenta" />

      <div className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-2xl bg-white p-3 shadow-card">
          <p className="font-display text-2xl font-extrabold text-brand-cocoa">{data?.done_today ?? "–"}</p>
          <p className="text-xs text-brand-ink/60">Entregas hoy</p>
          {!!data?.done_today && (
            <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">
              Comisión Al Toque: ${(data.done_today * 0.1).toFixed(2)}
            </p>
          )}
        </div>
        <div className="rounded-2xl bg-white p-3 shadow-card">
          <p className="font-display text-2xl font-extrabold text-brand-cocoa">{data?.available.length ?? "–"}</p>
          <p className="text-xs text-brand-ink/60">Por tomar</p>
        </div>
      </div>

      {pushOn === false && (
        <Card className="space-y-2">
          <p className="font-bold">🔔 Recibe los pedidos en tu celular</p>
          <p className="text-sm text-brand-ink/70">
            Te suena una notificación con cada pedido nuevo y cuando el local lo tiene listo, aunque cierres esta página.
          </p>
          <button
            type="button"
            disabled={pushBusy}
            onClick={activatePush}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand-cocoa font-bold text-white active:scale-[0.99] disabled:opacity-60"
          >
            {pushBusy ? <Spinner /> : "🔔"} Activar notificaciones
          </button>
          {pushMsg && <p className="text-sm font-semibold text-red-700">{pushMsg}</p>}
        </Card>
      )}
      {pushOn && (
        <p className="text-center text-xs font-semibold text-emerald-500">✅ Notificaciones activas en este celular</p>
      )}

      {!soundOn && pushOn !== false && (
        <button
          type="button"
          onClick={async () => setSoundOn(await unlockAlerts())}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-brand-cocoa font-bold text-brand-cocoa"
        >
          🔊 Activar sonido con la página abierta
        </button>
      )}

      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && (
        <div className="flex items-center justify-center gap-2 py-6 text-brand-ink/60">
          <Spinner /> Buscando pedidos…
        </div>
      )}

      {/* Mis entregas */}
      {data && data.mine.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold">Mis entregas</h2>
          {gpsError ? (
            <Notice tone="error">{gpsError}</Notice>
          ) : (
            <Notice tone="ok">📡 Compartiendo tu ubicación con el cliente. Deja esta página abierta.</Notice>
          )}
          {data.mine.map((o) => (
            <MyDelivery key={o.number} order={o} me={me} busy={busy === o.number} onStatus={(s) => setStatus(o, s)} />
          ))}
        </section>
      )}

      {/* Disponibles */}
      {data && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold">Pedidos para tomar</h2>
          {data.available.length === 0 ? (
            <Card>
              <p className="text-center text-brand-ink/60">No hay pedidos por ahora. Esta lista se actualiza sola.</p>
            </Card>
          ) : (
            data.available.map((o) => (
              <Card key={o.number} className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-lg font-extrabold">{code(o.number)}</p>
                    <p className="text-sm text-brand-ink/60">
                      {new Date(o.created_at).toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit" })} · {o.zone || "Sin barrio"}
                    </p>
                  </div>
                  <p className="font-display text-lg font-bold text-brand-cocoa">{money(Number(o.total))}</p>
                </div>
                <StoresList stores={o.stores} />
                <p className="text-sm">
                  🏠 <b>Entrega:</b> {o.address || o.zone}
                </p>
                <button
                  type="button"
                  disabled={busy === o.number}
                  onClick={() => take(o)}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand-cocoa font-bold text-white active:scale-[0.99] disabled:opacity-60"
                >
                  {busy === o.number ? <Spinner /> : "🛵"} Tomar este pedido
                </button>
              </Card>
            ))
          )}
        </section>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}

/** Cuenta regresiva del local: en cuánto estará listo para recoger. */
function StorePrepTime({ s }: { s: RiderStore }) {
  if (s.status === "recibido" && s.ready_by && s.prep_minutes)
    return <ReadyCountdown readyBy={s.ready_by} minutes={s.prep_minutes} compact />;
  if (s.status === "recibido") return <p className="text-xs font-semibold text-amber-800">⏳ El local está indicando el tiempo…</p>;
  if (s.status === "nuevo") return <p className="text-xs font-semibold text-brand-ink/60">⏳ Esperando que el local acepte</p>;
  return null;
}

function StoresList({ stores }: { stores: RiderStore[] }) {
  return (
    <ul className="space-y-1 text-sm">
      {stores
        .filter((s) => s.status !== "rechazado")
        .map((s) => (
          <li key={s.business_id} className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span>
                🛍️ <b>{s.name}</b> · {s.items.reduce((a, i) => a + Number(i.quantity), 0)} productos
              </span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${storeBadge(s.status)[1]}`}>
                {storeBadge(s.status)[0]}
              </span>
            </div>
            <StorePrepTime s={s} />
          </li>
        ))}
    </ul>
  );
}

function MyDelivery({
  order: o,
  me,
  busy,
  onStatus,
}: {
  order: RiderOrder;
  me: { lat: number; lng: number } | null;
  busy: boolean;
  onStatus: (s: "pendiente" | "en_camino" | "entregado") => void;
}) {
  const live = o.stores.filter((s) => s.status !== "rechazado");
  const points: MapPoint[] = [
    ...live
      .filter((s) => s.lat != null && s.lng != null)
      .map((s) => ({ kind: "tienda" as const, lat: s.lat!, lng: s.lng!, label: `<b>${s.name}</b>`, done: s.status === "listo" })),
    ...(o.lat != null && o.lng != null ? [{ kind: "casa" as const, lat: o.lat, lng: o.lng, label: `<b>${o.customer_name}</b><br>${o.address}` }] : []),
    ...(me ? [{ kind: "moto" as const, lat: me.lat, lng: me.lng, label: "<b>Tú</b>" }] : []),
  ];
  const enCamino = o.delivery_status === "en_camino";

  return (
    <Card className="space-y-3 border-2 border-brand-cocoa">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-display text-lg font-extrabold">{code(o.number)}</p>
          <p className="text-sm font-bold text-brand-cocoa">{enCamino ? "🛵 En camino al cliente" : "📦 Ve a recoger"}</p>
        </div>
        <p className="font-display text-lg font-bold">{money(Number(o.total))}</p>
      </div>

      <OrderMap points={points} height={220} />

      {/* Paso 1: recoger */}
      <div className="space-y-2 rounded-xl bg-brand-sand p-3">
        <p className="text-xs font-bold uppercase tracking-wide text-brand-ink/60">Recoger en</p>
        {live.map((s) => (
          <div key={s.business_id} className="space-y-1">
            <p className="flex items-center justify-between gap-2">
              <b>🛍️ {s.name}</b>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${storeBadge(s.status)[1]}`}>
                {storeBadge(s.status)[0]}
              </span>
            </p>
            <StorePrepTime s={s} />
            <p className="text-sm text-brand-ink/70">{s.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</p>
            <div className="flex gap-3 text-sm font-bold text-brand-cocoa">
              {s.lat != null && s.lng != null && (
                <a href={directions(s.lat, s.lng)} target="_blank" rel="noopener noreferrer" className="underline">
                  Cómo llegar
                </a>
              )}
              {s.phone && (
                <a href={`tel:${s.phone}`} className="underline">
                  Llamar al local
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Paso 2: entregar */}
      <div className="space-y-1 rounded-xl bg-white p-3 ring-1 ring-brand-sand">
        <p className="text-xs font-bold uppercase tracking-wide text-brand-ink/60">Entregar a</p>
        <p>
          <b>{o.customer_name || "Cliente"}</b>
        </p>
        <p className="text-sm">
          🏠 {o.address} {o.zone && `(${o.zone})`}
        </p>
        {o.payment && <p className="text-sm font-bold text-brand-ink">💵 {o.payment}</p>}
        <a
          href={o.lat != null && o.lng != null ? directions(o.lat, o.lng) : searchMap(`${o.address} ${o.zone}`)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block text-sm font-bold text-brand-cocoa underline"
        >
          Cómo llegar al cliente
        </a>
      </div>

      {enCamino ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onStatus("entregado")}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-emerald-500 text-lg font-bold text-white active:scale-[0.99] disabled:opacity-60"
        >
          {busy ? <Spinner /> : "✅"} Pedido entregado
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => onStatus("en_camino")}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-brand-cocoa text-lg font-bold text-white active:scale-[0.99] disabled:opacity-60"
        >
          {busy ? <Spinner /> : "📦"} Ya lo recogí, voy en camino
        </button>
      )}
      <div className="flex justify-between text-sm">
        <a
          href={whatsappUrl(`Hola, soy el motorizado del pedido ${code(o.number)}.`)}
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold text-[#128C7E] underline"
        >
          WhatsApp de Al Toque
        </a>
        {!enCamino && (
          <SecondaryButton onClick={() => onStatus("pendiente")} className="h-8 px-3 text-xs">
            Soltar pedido
          </SecondaryButton>
        )}
      </div>
    </Card>
  );
}
