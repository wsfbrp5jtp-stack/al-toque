"use client";

import ReadyCountdown from "@/components/ReadyCountdown";
import { useCallback, useEffect, useRef, useState } from "react";
import { callFunction, db, friendlyError } from "@/lib/supabase";
import {
  DEFAULT_SETTINGS,
  getAlertsPref,
  getSettings,
  saveSettings,
  type AlertSettings,
  needsIphoneInstall,
  playOrderSound,
  pushPermission,
  setAlertsPref,
  showOrderNotification,
  subscribePush,
  unlockAlerts,
  unsubscribePush,
  type PushStatus,
} from "@/lib/orderAlerts";
import { money } from "@/lib/utils";
import { STORE_CONFIG } from "@/data/menu";
import { Card, Notice, SecondaryButton, Spinner } from "@/components/ui";

export interface StoreOrderItem {
  name: string;
  quantity: number;
  price: number;
}

export interface StoreOrderRow {
  id: number;
  order_number: number;
  business_id: string;
  customer_name: string;
  items: StoreOrderItem[];
  subtotal: number;
  status: "nuevo" | "recibido" | "listo" | "rechazado";
  reject_reason?: string;
  created_at: string;
  /** Minutos en que el local dijo que el plato estará listo (1 a 40). Se elige una sola vez. */
  prep_minutes?: number | null;
  /** Hora en que el plato debe estar listo (la pone la base de datos al elegir el tiempo). */
  ready_by?: string | null;
}

const POLL_MS = 8000; // revisa pedidos nuevos cada 8 segundos
const RING_MS = 4000; // repite el timbre cada 4 segundos hasta que lo marquen

/**
 * Vigila los pedidos del negocio mientras el panel está abierto
 * (en cualquier pestaña del panel) y hace sonar el timbre.
 */
export function useStoreOrders(businessId: string) {
  const [orders, setOrders] = useState<StoreOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [alertsOn, setAlertsOn] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [push, setPush] = useState<PushStatus | null>(null);
  const [settings, setSettings] = useState<AlertSettings>(DEFAULT_SETTINGS);
  const seen = useRef<Set<number> | null>(null);

  // Configuración de avisos guardada en este teléfono
  useEffect(() => {
    const s = getSettings();
    setSettings(s);
    saveSettings(s);
  }, []);

  function updateSettings(patch: Partial<AlertSettings>) {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }

  const load = useCallback(async () => {
    try {
      const since = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
      const rows = await db<StoreOrderRow[]>(
        `store_orders?business_id=eq.${encodeURIComponent(businessId)}&created_at=gte.${since}&order=created_at.desc&limit=50&select=*`,
      );
      setOrders(rows);
      setError(null);
      // Pedidos que no habíamos visto: aviso del sistema
      const fresh = rows.filter((r) => r.status === "nuevo" && seen.current && !seen.current.has(r.id));
      if (fresh.length > 0) {
        const o = fresh[0];
        showOrderNotification(
          `🛍️ ¡Pedido nuevo! #${STORE_CONFIG.orderPrefix}-${o.order_number}`,
          `${o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")} · ${money(Number(o.subtotal))}`,
        );
      }
      seen.current = new Set(rows.map((r) => r.id));
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  // Revisión periódica (y al volver a la pestaña)
  useEffect(() => {
    load();
    const t = window.setInterval(load, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  // Si ya las había activado antes, renueva el registro del teléfono sin preguntar
  useEffect(() => {
    if (!getAlertsPref()) return;
    if (pushPermission() === "granted") subscribePush(businessId).then(setPush);
    else if (needsIphoneInstall()) setPush("iphone-instalar");
  }, [businessId]);

  // Si ya las había activado antes, el primer toque en la pantalla reactiva el sonido
  useEffect(() => {
    if (!getAlertsPref()) return;
    setNeedsTap(true);
    const onTap = async () => {
      const ok = await unlockAlerts();
      setAlertsOn(ok);
      setNeedsTap(!ok);
      setPush(await subscribePush(businessId));
    };
    window.addEventListener("pointerdown", onTap, { once: true });
    return () => window.removeEventListener("pointerdown", onTap);
  }, [businessId]);

  const pending = orders.filter((o) => o.status === "nuevo").length;

  // Timbre (repetido, si así lo configuró) mientras haya pedidos sin marcar como recibidos
  useEffect(() => {
    if (!alertsOn || pending === 0 || !settings.sound) return;
    playOrderSound(settings.tone);
    if (!settings.repeat) return;
    const t = window.setInterval(() => playOrderSound(settings.tone), RING_MS);
    return () => window.clearInterval(t);
  }, [alertsOn, pending, settings.sound, settings.repeat, settings.tone]);

  // Título de la pestaña parpadeando
  useEffect(() => {
    if (pending === 0) return;
    const original = document.title;
    let on = false;
    const t = window.setInterval(() => {
      on = !on;
      document.title = on ? `(${pending}) ¡Pedido nuevo!` : original;
    }, 1000);
    return () => {
      window.clearInterval(t);
      document.title = original;
    };
  }, [pending]);

  async function enableAlerts() {
    const ok = await unlockAlerts();
    setAlertsOn(ok);
    setNeedsTap(false);
    if (ok && settings.sound) playOrderSound(settings.tone);
    setPush(await subscribePush(businessId));
    return ok;
  }

  /** Manda una notificación de prueba a todos los teléfonos del negocio. */
  async function sendTest() {
    return callFunction<{ devices: number; sent: number; error?: string }>("pedido-push", {
      test: true,
      business_id: businessId,
    });
  }

  function disableAlerts() {
    setAlertsPref(false);
    setAlertsOn(false);
    setNeedsTap(false);
    setPush(null);
    unsubscribePush();
  }

  async function setStatus(o: StoreOrderRow, status: StoreOrderRow["status"], reason = "") {
    setOrders((list) => list.map((x) => (x.id === o.id ? { ...x, status, reject_reason: reason } : x)));
    try {
      await db(`store_orders?id=eq.${o.id}`, {
        method: "PATCH",
        body: status === "rechazado" ? { status, reject_reason: reason } : { status },
      });
      // Avisar al motorizado cuando todo el pedido está listo para recoger
      if (status === "listo") callFunction("pedido-push", { ready: o.order_number }).catch(() => null);
    } catch (e) {
      setError(friendlyError(e));
      load();
    }
  }

  /** Fija (una sola vez) en cuántos minutos estará listo el plato. Desde ahí corre la cuenta regresiva. */
  async function setPrepTime(o: StoreOrderRow, minutes: number) {
    const optimistic = new Date(Date.now() + minutes * 60_000).toISOString();
    setOrders((list) => list.map((x) => (x.id === o.id ? { ...x, prep_minutes: minutes, ready_by: optimistic } : x)));
    try {
      const rows = await db<StoreOrderRow[]>(`store_orders?id=eq.${o.id}&select=*`, {
        method: "PATCH",
        body: { prep_minutes: minutes },
        returnRows: true,
      });
      const row = rows?.[0];
      if (row) setOrders((list) => list.map((x) => (x.id === o.id ? { ...x, ...row } : x)));
    } catch (e) {
      setError(friendlyError(e));
      load();
    }
  }

  return {
    orders,
    loading,
    error,
    pending,
    alertsOn,
    needsTap,
    push,
    settings,
    updateSettings,
    enableAlerts,
    disableAlerts,
    sendTest,
    setStatus,
    setPrepTime,
    reload: load,
  };
}

export type StoreOrdersState = ReturnType<typeof useStoreOrders>;

/** Aviso fijo arriba del panel cuando hay pedidos sin atender. */
export function NewOrderBanner({ state, onOpen }: { state: StoreOrdersState; onOpen: () => void }) {
  if (state.pending === 0) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="mb-3 flex w-full animate-pulse items-center justify-between gap-2 rounded-xl bg-brand-cocoa px-4 py-3 text-left font-bold text-white shadow-float"
    >
      <span>
        🔔 {state.pending === 1 ? "¡Tienes 1 pedido nuevo!" : `¡Tienes ${state.pending} pedidos nuevos!`}
      </span>
      <span className="shrink-0 underline">Ver</span>
    </button>
  );
}

export default function OrdersTab({
  state,
  onSettings,
}: {
  state: StoreOrdersState;
  onSettings: () => void;
}) {
  const { orders, loading, error, alertsOn, needsTap } = state;

  return (
    <div className="space-y-3">
      <AlertsCard state={state} alertsOn={alertsOn} needsTap={needsTap} />
      <button type="button" onClick={onSettings} className="w-full text-center text-sm font-bold text-brand-cocoa underline">
        ⚙️ Configurar notificaciones y sonido
      </button>

      {error && <Notice tone="error">{error}</Notice>}

      {loading && orders.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-8 text-brand-ink/60">
          <Spinner /> Buscando pedidos…
        </div>
      ) : orders.length === 0 ? (
        <Card>
          <p className="text-center text-brand-ink/60">Todavía no tienes pedidos. Cuando un cliente te pida algo, aparecerá aquí y sonará el timbre.</p>
        </Card>
      ) : (
        orders.map((o) => (
          <OrderCard
            key={o.id}
            order={o}
            onStatus={(s, r) => state.setStatus(o, s, r)}
            onPrepTime={(m) => state.setPrepTime(o, m)}
          />
        ))
      )}
    </div>
  );
}

export function PushNote({ push }: { push: PushStatus | null }) {
  if (!push) return null;
  const msg: Record<PushStatus, [string, "ok" | "warn" | "error"]> = {
    activo: ["📱 Este teléfono recibirá cada pedido con sonido y vibración, aunque cierres la página.", "ok"],
    bloqueado: [
      "Las notificaciones están bloqueadas. Toca el candado junto a la dirección de la página → Notificaciones → Permitir, y vuelve a tocar Activar.",
      "error",
    ],
    "iphone-instalar": [
      "En iPhone: toca Compartir (el cuadrito con flecha) → «Agregar a inicio», abre Al Toque desde ese ícono y vuelve a tocar Activar.",
      "warn",
    ],
    "no-soportado": ["Este navegador no recibe notificaciones con la página cerrada. Usa Chrome. Mientras la página esté abierta, igual suena.", "warn"],
    error: ["No se pudo activar el aviso con la página cerrada. Revisa tu internet y vuelve a tocar Activar.", "warn"],
  };
  const [text, tone] = msg[push];
  return <Notice tone={tone}>{text}</Notice>;
}

function AlertsCard({ state, alertsOn, needsTap }: { state: StoreOrdersState; alertsOn: boolean; needsTap: boolean }) {
  if (alertsOn || (state.push === "activo" && !needsTap))
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-100 px-3 py-2 text-sm text-emerald-900">
          <span>🔔 Alertas activadas.{alertsOn ? " Con la página abierta suena el timbre." : ""}</span>
          <button type="button" onClick={state.disableAlerts} className="shrink-0 font-bold underline">
            Apagar
          </button>
        </div>
        {state.push !== "activo" && <PushNote push={state.push} />}
      </div>
    );
  return (
    <Card className="space-y-2 border-2 border-brand-cocoa">
      <p className="font-bold text-brand-ink">
        {needsTap ? "Toca el botón para volver a activar el sonido" : "Activa las alertas para que suene cuando te pidan algo"}
      </p>
      <p className="text-sm text-brand-ink/70">
        Te llegará una notificación a la pantalla, y el teléfono sonará y vibrará con cada pedido, aunque la página esté
        cerrada. Cuando el navegador te pregunte, toca <b>Permitir</b>.
      </p>
      <button
        type="button"
        onClick={() => state.enableAlerts()}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand-cocoa font-bold text-white shadow-float active:scale-[0.99]"
      >
        🔔 Activar alertas con sonido
      </button>
      <PushNote push={state.push} />
    </Card>
  );
}

const REJECT_REASONS = [
  "No tenemos ese producto ahora",
  "Estamos por cerrar",
  "Mucha demanda, no alcanzamos",
  "Precio desactualizado",
];

function OrderCard({
  order,
  onStatus,
  onPrepTime,
}: {
  order: StoreOrderRow;
  onStatus: (s: StoreOrderRow["status"], reason?: string) => void;
  onPrepTime: (minutes: number) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  const [other, setOther] = useState("");
  const time = new Date(order.created_at).toLocaleString("es-EC", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  const isNew = order.status === "nuevo";
  const rejected = order.status === "rechazado";
  return (
    <Card className={isNew ? "border-2 border-brand-cocoa" : rejected ? "opacity-70" : ""}>
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <p className="font-display text-lg font-extrabold text-brand-ink">
            #{STORE_CONFIG.orderPrefix}-{order.order_number}
          </p>
          <p className="text-sm text-brand-ink/60">
            {order.customer_name || "Cliente"} · {time}
          </p>
        </div>
        <StatusPill status={order.status} cancelled={order.reject_reason === "Cancelado por el cliente"} />
      </div>
      {order.status === "recibido" && !order.prep_minutes && <PrepTimePicker onPick={onPrepTime} />}
      {order.status === "recibido" && order.prep_minutes && order.ready_by ? (
        <ReadyCountdown readyBy={order.ready_by} minutes={order.prep_minutes} />
      ) : null}
      <ul className="mb-2 space-y-1 text-[15px]">
        {order.items.map((i, k) => (
          <li key={k} className="flex justify-between gap-2">
            <span>
              <b>{i.quantity}×</b> {i.name}
            </span>
            <span className="text-brand-ink/60">{money(Number(i.price) * Number(i.quantity))}</span>
          </li>
        ))}
      </ul>
      <div className="mb-3 flex justify-between border-t border-brand-sand pt-2 font-bold">
        <span>Total productos</span>
        <span>{money(Number(order.subtotal))}</span>
      </div>
      {rejected && (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{order.reject_reason === "Cancelado por el cliente" ? "El cliente canceló este pedido antes de que lo aceptaras." : `Rechazado: ${order.reject_reason || "sin motivo"}`}</p>
      )}
      {isNew && !rejecting && (
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <button
            type="button"
            onClick={() => onStatus("recibido")}
            className="flex h-12 items-center justify-center rounded-full bg-brand-cocoa font-bold text-white active:scale-[0.99]"
          >
            ✓ Aceptar pedido
          </button>
          <button
            type="button"
            onClick={() => setRejecting(true)}
            className="flex h-12 items-center justify-center rounded-full border-2 border-zinc-300 px-4 font-bold text-zinc-700 active:scale-95"
          >
            ✕ Rechazar
          </button>
        </div>
      )}
      {isNew && rejecting && (
        <div className="space-y-2 rounded-xl bg-red-50 p-3">
          <p className="font-bold text-red-900">¿Por qué lo rechazas? El cliente lo verá.</p>
          {REJECT_REASONS.map((r) => (
            <label key={r} className="flex items-center gap-2 text-sm">
              <input type="radio" name={`motivo-${order.id}`} checked={reason === r} onChange={() => setReason(r)} />
              {r}
            </label>
          ))}
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name={`motivo-${order.id}`} checked={reason === "otro"} onChange={() => setReason("otro")} />
            Otro motivo
          </label>
          {reason === "otro" && (
            <input
              value={other}
              onChange={(e) => setOther(e.target.value.slice(0, 120))}
              placeholder="Escribe el motivo"
              className="h-11 w-full rounded-xl border border-red-200 bg-white px-3 text-base outline-none"
            />
          )}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <SecondaryButton onClick={() => setRejecting(false)}>Volver</SecondaryButton>
            <button
              type="button"
              disabled={reason === "otro" && other.trim().length < 3}
              onClick={() => onStatus("rechazado", reason === "otro" ? other.trim() : reason)}
              className="flex h-11 items-center justify-center rounded-full bg-zinc-800 text-sm font-bold text-white disabled:opacity-50"
            >
              Rechazar pedido
            </button>
          </div>
        </div>
      )}
      {order.status === "recibido" && order.prep_minutes ? (
        <SecondaryButton className="w-full" onClick={() => onStatus("listo")}>
          Listo para el motorizado
        </SecondaryButton>
      ) : null}
    </Card>
  );
}

const PREP_OPTIONS = [5, 10, 15, 20, 30, 40];

/** Selección obligatoria después de aceptar: en qué tiempo estará listo el plato. */
function PrepTimePicker({ onPick }: { onPick: (minutes: number) => void }) {
  const [sel, setSel] = useState<number | null>(null);
  const [other, setOther] = useState("");
  const otherN = Number(other);
  const otherOk = /^\d{1,2}$/.test(other) && otherN >= 1 && otherN <= 40;
  const chosen = sel === -1 ? (otherOk ? otherN : null) : sel;
  return (
    <div className="mb-3 space-y-2 rounded-xl border-2 border-amber-400 bg-amber-50 p-3">
      <p className="font-bold text-amber-900">⏱️ ¿En qué tiempo estará listo el plato?</p>
      <p className="text-xs text-amber-900/80">Obligatorio. El cliente y el motorizado verán la cuenta regresiva. No se puede cambiar.</p>
      <div className="grid grid-cols-4 gap-2">
        {PREP_OPTIONS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setSel(m)}
            className={`h-12 rounded-xl text-sm font-extrabold ${sel === m ? "bg-brand-cocoa text-white" : "border border-amber-300 bg-white text-brand-ink"}`}
          >
            {m} min
          </button>
        ))}
        <button
          type="button"
          onClick={() => setSel(-1)}
          className={`h-12 rounded-xl text-sm font-extrabold ${sel === -1 ? "bg-brand-cocoa text-white" : "border border-amber-300 bg-white text-brand-ink"}`}
        >
          Otro
        </button>
      </div>
      {sel === -1 && (
        <div className="flex items-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={40}
            autoFocus
            value={other}
            onChange={(e) => setOther(e.target.value.replace(/\D/g, "").slice(0, 2))}
            placeholder="1 a 40"
            className="h-12 w-full rounded-xl border border-amber-300 bg-white px-3 text-center text-xl font-extrabold text-[#1D1D1F] outline-none"
          />
          <span className="shrink-0 font-bold text-amber-900">min</span>
        </div>
      )}
      <button
        type="button"
        disabled={chosen == null}
        onClick={() => chosen != null && onPick(chosen)}
        className="flex h-12 w-full items-center justify-center rounded-full bg-emerald-600 font-bold text-white disabled:opacity-50"
      >
        {chosen != null ? `Confirmar: listo en ${chosen} min` : "Elige un tiempo"}
      </button>
    </div>
  );
}

function StatusPill({ status, cancelled }: { status: StoreOrderRow["status"]; cancelled?: boolean }) {
  if (cancelled) return <span className="shrink-0 rounded-full bg-zinc-200 px-3 py-1 text-xs font-bold text-zinc-700">Cancelado</span>;
  const map = {
    nuevo: ["Nuevo", "bg-brand-cocoa text-white"],
    recibido: ["Preparando", "bg-amber-100 text-amber-900"],
    listo: ["Listo", "bg-emerald-100 text-emerald-900"],
    rechazado: ["Rechazado", "bg-zinc-200 text-zinc-700"],
  } as const;
  const [label, cls] = map[status];
  return <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${cls}`}>{label}</span>;
}
