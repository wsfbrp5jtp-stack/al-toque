"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { db, friendlyError } from "@/lib/supabase";
import { money } from "@/lib/utils";
import { Card, LoadingScreen, Notice } from "@/components/ui";

/* ------------------------------------------------------------------ */
/* Contabilidad: todos los pedidos por día, semana, mes y año.         */
/* Las fechas se cuentan en hora de Ecuador (UTC-5, sin horario de     */
/* verano), sin importar la zona horaria del teléfono.                 */
/* ------------------------------------------------------------------ */

type Period = "dia" | "semana" | "mes" | "anio";

const PERIODS: [Period, string][] = [
  ["dia", "Día"],
  ["semana", "Semana"],
  ["mes", "Mes"],
  ["anio", "Año"],
];

const OFFSET = 5 * 3600 * 1000; // Ecuador = UTC-5
/** Comisión que cada motorizado le paga a Al Toque por cada carrera entregada. */
export const RIDER_COMMISSION = 0.1;
const isRide = (o: { state: string; rider: string }) => o.state === "entregado" && !!o.rider;
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

interface Ymd {
  y: number;
  m: number; // 0-11
  d: number;
}

interface OrderRow {
  number: number;
  created_at: string;
  customer_name: string;
  total: number;
  payment_note: string | null;
  delivery_status: string | null;
  rider_name: string | null;
  zone: string | null;
  address: string | null;
  business_id: string | null;
}

interface Item {
  name: string;
  quantity: number;
  price: number;
}

interface StoreRow {
  order_number: number;
  business_id: string;
  items: Item[] | null;
  subtotal: number;
  status: string;
  reject_reason: string | null;
}

type Pay = "efectivo" | "transferencia" | "otro";
type State = "rechazado" | "entregado" | "en_camino" | "asignado" | "nuevo" | "preparando" | "antiguo";

interface Order {
  number: number;
  at: Date; // instante real
  local: Ymd & { h: number; min: number; dow: number };
  customer: string;
  stores: (StoreRow & { name: string })[];
  storeNames: string; // nombres de los locales (también para pedidos antiguos)
  products: number; // productos que sí se vendieron (sin rechazados)
  delivery: number; // envío
  charged: number; // lo que se cobró al cliente (0 si fue rechazado entero)
  pay: Pay;
  payNote: string;
  state: State;
  rider: string;
  zone: string;
  address: string;
}

/* ----------------------------- fechas ----------------------------- */

function todayLocal(): Ymd {
  const d = new Date(Date.now() - OFFSET);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() };
}

/** Instante UTC de la medianoche de Ecuador de esa fecha (acepta días/meses desbordados). */
function instant(y: number, m: number, d: number): Date {
  return new Date(Date.UTC(y, m, d) + OFFSET);
}

function norm(y: number, m: number, d: number): Ymd {
  const t = new Date(Date.UTC(y, m, d));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
}

function rangeOf(p: Period, a: Ymd): { from: Date; to: Date } {
  if (p === "dia") return { from: instant(a.y, a.m, a.d), to: instant(a.y, a.m, a.d + 1) };
  if (p === "semana") {
    const dow = (new Date(Date.UTC(a.y, a.m, a.d)).getUTCDay() + 6) % 7; // lunes = 0
    return { from: instant(a.y, a.m, a.d - dow), to: instant(a.y, a.m, a.d - dow + 7) };
  }
  if (p === "mes") return { from: instant(a.y, a.m, 1), to: instant(a.y, a.m + 1, 1) };
  return { from: instant(a.y, 0, 1), to: instant(a.y + 1, 0, 1) };
}

function shift(p: Period, a: Ymd, dir: number): Ymd {
  if (p === "dia") return norm(a.y, a.m, a.d + dir);
  if (p === "semana") return norm(a.y, a.m, a.d + 7 * dir);
  if (p === "mes") return norm(a.y, a.m + dir, 1);
  return { y: a.y + dir, m: 0, d: 1 };
}

function localOf(at: Date) {
  const t = new Date(at.getTime() - OFFSET);
  return {
    y: t.getUTCFullYear(),
    m: t.getUTCMonth(),
    d: t.getUTCDate(),
    h: t.getUTCHours(),
    min: t.getUTCMinutes(),
    dow: t.getUTCDay(),
  };
}

function label(p: Period, a: Ymd): string {
  if (p === "dia") {
    const dow = new Date(Date.UTC(a.y, a.m, a.d)).getUTCDay();
    return `${cap(DAYS[dow])} ${a.d} de ${MONTHS[a.m]} ${a.y}`;
  }
  if (p === "semana") {
    const { from, to } = rangeOf(p, a);
    const s = localOf(from);
    const e = localOf(new Date(to.getTime() - 1));
    return `${s.d} ${MONTHS_SHORT[s.m]} – ${e.d} ${MONTHS_SHORT[e.m]} ${e.y}`;
  }
  if (p === "mes") return `${cap(MONTHS[a.m])} ${a.y}`;
  return String(a.y);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const hhmm = (h: number, m: number) => {
  const am = h < 12;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${am ? "a. m." : "p. m."}`;
};
const round = (n: number) => Math.round(n * 100) / 100;

/* ----------------------------- datos ----------------------------- */

async function fetchAll<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  const page = 1000;
  for (let offset = 0; offset < 50000; offset += page) {
    const rows = await db<T[]>(`${path}&limit=${page}&offset=${offset}`);
    out.push(...rows);
    if (rows.length < page) break;
  }
  return out;
}

function payOf(note: string): Pay {
  const n = note.toLowerCase();
  if (n.includes("transferencia")) return "transferencia";
  if (n.includes("efectivo")) return "efectivo";
  return "otro";
}

function build(orders: OrderRow[], stores: StoreRow[], names: Record<string, string>): Order[] {
  const byNumber = new Map<number, (StoreRow & { name: string })[]>();
  for (const s of stores) {
    const list = byNumber.get(s.order_number) ?? [];
    list.push({ ...s, items: Array.isArray(s.items) ? s.items : [], name: names[s.business_id] ?? s.business_id });
    byNumber.set(s.order_number, list);
  }
  return orders.map((o) => {
    const at = new Date(o.created_at);
    const st = byNumber.get(o.number) ?? [];
    const total = Number(o.total) || 0;
    const allSub = st.reduce((a, s) => a + (Number(s.subtotal) || 0), 0);
    const okSub = st.filter((s) => s.status !== "rechazado").reduce((a, s) => a + (Number(s.subtotal) || 0), 0);
    const allRejected = st.length > 0 && st.every((s) => s.status === "rechazado");
    const products = st.length ? okSub : total;
    const delivery = st.length ? Math.max(0, total - allSub) : 0;
    const charged = allRejected ? 0 : round(products + delivery);
    let state: State = "preparando";
    if (!st.length) state = "antiguo";
    else if (allRejected) state = "rechazado";
    else if (o.delivery_status === "entregado") state = "entregado";
    else if (o.delivery_status === "en_camino") state = "en_camino";
    else if (o.delivery_status === "asignado") state = "asignado";
    else if (st.some((s) => s.status === "nuevo")) state = "nuevo";
    const note = o.payment_note ?? "";
    return {
      number: o.number,
      at,
      local: localOf(at),
      customer: o.customer_name || "Sin nombre",
      stores: st,
      storeNames: st.length
        ? st.map((s) => s.name).join(" + ")
        : o.business_id
          ? names[o.business_id] ?? o.business_id
          : "",
      products: allRejected ? 0 : round(products),
      delivery: allRejected ? 0 : round(delivery),
      charged,
      pay: payOf(note),
      payNote: note,
      state,
      rider: o.rider_name ?? "",
      zone: o.zone ?? "",
      address: o.address ?? "",
    };
  });
}

const STATE_LABEL: Record<State, [string, string]> = {
  rechazado: ["Rechazado", "bg-red-100 text-red-700"],
  entregado: ["Entregado", "bg-emerald-100 text-emerald-700"],
  en_camino: ["En camino", "bg-sky-100 text-sky-700"],
  asignado: ["Con motorizado", "bg-sky-100 text-sky-700"],
  nuevo: ["Nuevo", "bg-amber-100 text-amber-800"],
  preparando: ["Preparando", "bg-amber-100 text-amber-800"],
  antiguo: ["Sin seguimiento", "bg-gray-100 text-gray-600"],
};

const PAY_LABEL: Record<Pay, string> = {
  efectivo: "💵 Efectivo",
  transferencia: "🏦 Transferencia",
  otro: "—",
};

/* --------------------------- resumen --------------------------- */

function summarize(list: Order[]) {
  const valid = list.filter((o) => o.state !== "rechazado");
  const sum = (f: (o: Order) => number, l = valid) => round(l.reduce((a, o) => a + f(o), 0));
  return {
    count: valid.length,
    rejected: list.length - valid.length,
    charged: sum((o) => o.charged),
    products: sum((o) => o.products),
    delivery: sum((o) => o.delivery),
    cash: sum((o) => o.charged, valid.filter((o) => o.pay === "efectivo")),
    transfer: sum((o) => o.charged, valid.filter((o) => o.pay === "transferencia")),
    other: sum((o) => o.charged, valid.filter((o) => o.pay === "otro")),
    delivered: valid.filter((o) => o.state === "entregado").length,
    rides: valid.filter(isRide).length,
    commission: round(valid.filter(isRide).length * RIDER_COMMISSION),
  };
}

/* ---------------------------- exportar ---------------------------- */

function exportCsv(list: Order[], fileLabel: string) {
  const num = (n: number) => n.toFixed(2).replace(".", ",");
  const esc = (s: string) => `"${String(s).replace(/"/g, '""')}"`;
  const head = ["Fecha", "Hora", "Pedido", "Cliente", "Locales", "Productos", "Envío", "Total cobrado", "Comisión motorizado", "Pago", "Estado", "Motorizado", "Barrio", "Detalle"];
  const rows = [...list]
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .map((o) => [
      `${String(o.local.d).padStart(2, "0")}/${String(o.local.m + 1).padStart(2, "0")}/${o.local.y}`,
      `${String(o.local.h).padStart(2, "0")}:${String(o.local.min).padStart(2, "0")}`,
      `PED-${o.number}`,
      esc(o.customer),
      esc(o.storeNames),
      num(o.products),
      num(o.delivery),
      num(o.charged),
      num(isRide(o) ? RIDER_COMMISSION : 0),
      esc(PAY_LABEL[o.pay].replace(/^\S+\s/, "")),
      STATE_LABEL[o.state][0],
      esc(o.rider),
      esc(o.zone),
      esc(
        o.stores
          .map((s) => `${s.name}: ${(s.items ?? []).map((i) => `${i.quantity}x ${i.name}`).join(", ")}${s.status === "rechazado" ? " (rechazado)" : ""}`)
          .join(" | "),
      ),
    ].join(";"));
  const s = summarize(list);
  rows.push("");
  rows.push(["", "", "TOTAL", `${s.count} pedidos`, "", num(s.products), num(s.delivery), num(s.charged), num(s.commission)].join(";"));
  const csv = "﻿" + [head.join(";"), ...rows].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `al-toque-pedidos-${fileLabel}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ----------------------------- vista ----------------------------- */

export default function AdminOrders() {
  const [period, setPeriod] = useState<Period>("dia");
  const [anchor, setAnchor] = useState<Ymd>(todayLocal);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<"todos" | "validos" | "rechazados">("todos");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<number | null>(null);

  const { from, to } = useMemo(() => rangeOf(period, anchor), [period, anchor]);
  const isCurrent = useMemo(() => {
    const now = Date.now();
    return now >= from.getTime() && now < to.getTime();
  }, [from, to]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const range = `and=(created_at.gte.${from.toISOString()},created_at.lt.${to.toISOString()})`;
      const [o, s, b] = await Promise.all([
        fetchAll<OrderRow>(
          `orders?select=number,created_at,customer_name,total,payment_note,delivery_status,rider_name,zone,address,business_id&${range}&order=created_at.desc`,
        ),
        // Los pedidos por local se crean en el mismo momento; margen de 1 min por si acaso.
        fetchAll<StoreRow>(
          `store_orders?select=order_number,business_id,items,subtotal,status,reject_reason&and=(created_at.gte.${new Date(
            from.getTime() - 60000,
          ).toISOString()},created_at.lt.${new Date(to.getTime() + 60000).toISOString()})&order=id`,
        ),
        db<{ id: string; name: string }[]>("businesses?select=id,name"),
      ]);
      const names = Object.fromEntries(b.map((x) => [x.id, x.name]));
      setOrders(build(o, s, names));
      setError(null);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    setOrders(null);
    setOpen(null);
    load();
  }, [load]);

  // Si estás viendo el periodo actual, se actualiza solo cada minuto.
  useEffect(() => {
    if (!isCurrent) return;
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [isCurrent, load]);

  const all = orders ?? [];
  const sum = summarize(all);

  // Desglose: semana/mes → por día; año → por mes; día → por hora.
  const breakdown = useMemo(() => {
    const map = new Map<string, { key: string; label: string; go?: Ymd; list: Order[]; sort: number }>();
    for (const o of all) {
      let key: string, lab: string, go: Ymd | undefined, sort: number;
      if (period === "anio") {
        key = `m${o.local.m}`;
        lab = cap(MONTHS[o.local.m]);
        go = { y: o.local.y, m: o.local.m, d: 1 };
        sort = o.local.m;
      } else if (period === "dia") {
        key = `h${o.local.h}`;
        lab = `${hhmm(o.local.h, 0)} – ${hhmm((o.local.h + 1) % 24, 0)}`;
        sort = o.local.h;
      } else {
        key = `d${o.local.m}-${o.local.d}`;
        lab = `${cap(DAYS[o.local.dow]).slice(0, 3)} ${o.local.d} ${MONTHS_SHORT[o.local.m]}`;
        go = { y: o.local.y, m: o.local.m, d: o.local.d };
        sort = o.local.m * 100 + o.local.d;
      }
      const g = map.get(key) ?? { key, label: lab, go, list: [], sort };
      g.list.push(o);
      map.set(key, g);
    }
    return [...map.values()].sort((a, b) => a.sort - b.sort).map((g) => ({ ...g, s: summarize(g.list) }));
  }, [all, period]);
  const maxCharged = Math.max(1, ...breakdown.map((g) => g.s.charged));

  // Por local
  const byStore = useMemo(() => {
    const map = new Map<string, { name: string; count: number; sales: number; rejected: number }>();
    for (const o of all)
      for (const s of o.stores) {
        const g = map.get(s.business_id) ?? { name: s.name, count: 0, sales: 0, rejected: 0 };
        if (s.status === "rechazado") g.rejected += 1;
        else {
          g.count += 1;
          g.sales = round(g.sales + (Number(s.subtotal) || 0));
        }
        map.set(s.business_id, g);
      }
    return [...map.values()].sort((a, b) => b.sales - a.sales);
  }, [all]);

  // Por motorizado
  const byRider = useMemo(() => {
    const map = new Map<string, { count: number; delivery: number; commission: number }>();
    for (const o of all) {
      if (!isRide(o)) continue;
      const g = map.get(o.rider) ?? { count: 0, delivery: 0, commission: 0 };
      g.count += 1;
      g.delivery = round(g.delivery + o.delivery);
      g.commission = round(g.count * RIDER_COMMISSION);
      map.set(o.rider, g);
    }
    return [...map.entries()].sort((a, b) => b[1].count - a[1].count);
  }, [all]);

  const q = query.trim().toLowerCase();
  const shown = all.filter((o) => {
    if (filter === "validos" && o.state === "rechazado") return false;
    if (filter === "rechazados" && o.state !== "rechazado") return false;
    if (!q) return true;
    return (
      `ped-${o.number}`.includes(q) ||
      String(o.number).includes(q) ||
      o.customer.toLowerCase().includes(q) ||
      o.storeNames.toLowerCase().includes(q) ||
      o.rider.toLowerCase().includes(q)
    );
  });

  // Lista agrupada por día
  const days = useMemo(() => {
    const map = new Map<string, { label: string; list: Order[] }>();
    for (const o of shown) {
      const key = `${o.local.y}-${o.local.m}-${o.local.d}`;
      const g = map.get(key) ?? {
        label: `${cap(DAYS[o.local.dow])} ${o.local.d} de ${MONTHS[o.local.m]}`,
        list: [],
      };
      g.list.push(o);
      map.set(key, g);
    }
    return [...map.values()];
  }, [shown]);

  const fileLabel =
    period === "dia"
      ? `${anchor.y}-${String(anchor.m + 1).padStart(2, "0")}-${String(anchor.d).padStart(2, "0")}`
      : period === "semana"
        ? `semana-${localOf(from).y}-${String(localOf(from).m + 1).padStart(2, "0")}-${String(localOf(from).d).padStart(2, "0")}`
        : period === "mes"
          ? `${anchor.y}-${String(anchor.m + 1).padStart(2, "0")}`
          : `${anchor.y}`;

  function drill(go: Ymd) {
    setPeriod(period === "anio" ? "mes" : "dia");
    setAnchor(go);
  }

  return (
    <section>
      {/* Periodo */}
      <div className="mb-3 grid grid-cols-4 rounded-full bg-brand-sand p-1" role="tablist">
        {PERIODS.map(([p, l]) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={period === p}
            onClick={() => setPeriod(p)}
            className={`h-10 rounded-full text-[13px] font-bold transition ${
              period === p ? "bg-white text-brand-cocoa shadow-card" : "text-brand-ink/60"
            }`}
          >
            {l}
          </button>
        ))}
      </div>

      <div className="mb-3 flex items-center gap-2">
        <button
          type="button"
          aria-label="Periodo anterior"
          onClick={() => setAnchor(shift(period, anchor, -1))}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-lg font-bold text-brand-cocoa shadow-card active:scale-95"
        >
          ‹
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate font-display text-lg font-bold leading-tight">{label(period, anchor)}</p>
          {!isCurrent && (
            <button type="button" onClick={() => setAnchor(todayLocal())} className="text-xs font-bold text-brand-cocoa underline">
              Volver a hoy
            </button>
          )}
          {isCurrent && <p className="text-xs text-brand-ink/50">{loading ? "Actualizando…" : "Periodo actual · se actualiza solo"}</p>}
        </div>
        <button
          type="button"
          aria-label="Periodo siguiente"
          onClick={() => setAnchor(shift(period, anchor, 1))}
          disabled={isCurrent}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-lg font-bold text-brand-cocoa shadow-card active:scale-95 disabled:opacity-30"
        >
          ›
        </button>
      </div>

      {error && <Notice tone="error">{error}</Notice>}
      {!orders && !error && <LoadingScreen text="Cargando pedidos…" />}

      {orders && (
        <>
          {/* Resumen */}
          <Card className="mb-3">
            <p className="text-xs font-bold uppercase tracking-wide text-brand-ink/50">Total cobrado a clientes</p>
            <p className="font-display text-4xl font-bold text-brand-cocoa">{money(sum.charged)}</p>
            <p className="text-sm text-brand-ink/60">
              {sum.count} {sum.count === 1 ? "pedido" : "pedidos"}
              {sum.count > 0 && <> · promedio {money(round(sum.charged / sum.count))}</>}
              {sum.rejected > 0 && <> · {sum.rejected} rechazado{sum.rejected === 1 ? "" : "s"}</>}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Stat label="🍔 Productos (para los locales)" value={money(sum.products)} />
              <Stat label="🛵 Envíos cobrados" value={money(sum.delivery)} />
              <Stat label="💵 En efectivo" value={money(sum.cash)} />
              <Stat label="🏦 Por transferencia" value={money(sum.transfer)} />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-emerald-50 p-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-emerald-800">💼 Ingreso Al Toque · comisión motorizados</p>
                <p className="text-xs text-emerald-700/80">
                  {money(RIDER_COMMISSION)} por carrera × {sum.rides} carrera{sum.rides === 1 ? "" : "s"} entregada{sum.rides === 1 ? "" : "s"}
                </p>
              </div>
              <p className="shrink-0 font-display text-2xl font-bold text-emerald-700">{money(sum.commission)}</p>
            </div>
            {sum.other > 0 && (
              <p className="mt-2 text-xs text-brand-ink/50">
                {money(sum.other)} de pedidos antiguos sin forma de pago registrada.
              </p>
            )}
            <button
              type="button"
              disabled={all.length === 0}
              onClick={() => exportCsv(all, fileLabel)}
              className="mt-3 h-11 w-full rounded-full bg-emerald-600 text-sm font-bold text-white active:scale-95 disabled:opacity-40"
            >
              ⬇️ Descargar para Excel
            </button>
          </Card>

          {/* Desglose */}
          {breakdown.length > 0 && period !== "dia" && (
            <Card className="mb-3">
              <p className="mb-2 font-display text-lg font-bold">
                {period === "anio" ? "Por mes" : "Por día"}
              </p>
              <ul className="space-y-1">
                {breakdown.map((g) => (
                  <li key={g.key}>
                    <button
                      type="button"
                      onClick={() => g.go && drill(g.go)}
                      className="w-full rounded-xl px-2 py-1.5 text-left active:bg-brand-sand"
                    >
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="font-bold">{g.label}</span>
                        <span>
                          <span className="text-brand-ink/50">{g.s.count} ped. · </span>
                          <b>{money(g.s.charged)}</b> <span className="text-brand-ink/40">›</span>
                        </span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-brand-sand">
                        <div className="h-full rounded-full bg-brand-cocoa" style={{ width: `${(g.s.charged / maxCharged) * 100}%` }} />
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-brand-ink/50">Toca una fila para ver ese {period === "anio" ? "mes" : "día"}.</p>
            </Card>
          )}

          {/* Por local y motorizado */}
          {(byStore.length > 0 || byRider.length > 0) && (
            <Card className="mb-3">
              {byStore.length > 0 && (
                <>
                  <p className="mb-1 font-display text-lg font-bold">Por local</p>
                  <table className="w-full text-sm">
                    <tbody>
                      {byStore.map((s) => (
                        <tr key={s.name} className="border-b border-brand-sand last:border-0">
                          <td className="py-1.5 font-semibold">{s.name}</td>
                          <td className="py-1.5 text-right text-brand-ink/60">
                            {s.count} ped.{s.rejected > 0 && <span className="text-red-600"> · {s.rejected} rech.</span>}
                          </td>
                          <td className="py-1.5 pl-2 text-right font-bold">{money(s.sales)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
              {byRider.length > 0 && (
                <>
                  <p className="mb-1 mt-3 font-display text-lg font-bold">Por motorizado</p>
                  <ul className="space-y-2">
                    {byRider.map(([name, g]) => (
                      <li key={name} className="rounded-xl bg-brand-sand p-2.5 text-sm">
                        <p className="flex justify-between font-bold">
                          <span>🛵 {name}</span>
                          <span>{g.count} carrera{g.count === 1 ? "" : "s"}</span>
                        </p>
                        <p className="flex justify-between text-brand-ink/70">
                          <span>Envíos cobrados</span>
                          <span>{money(g.delivery)}</span>
                        </p>
                        <p className="flex justify-between font-semibold text-emerald-700">
                          <span>Comisión para Al Toque ({money(RIDER_COMMISSION)} c/u)</span>
                          <span>{money(g.commission)}</span>
                        </p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
          )}

          {/* Lista */}
          <div className="mb-2 mt-4 flex items-center justify-between gap-2">
            <p className="font-display text-lg font-bold">Pedidos ({shown.length})</p>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as typeof filter)}
              className="h-9 rounded-full border border-brand-sand bg-white px-3 text-sm font-semibold"
            >
              <option value="todos">Todos</option>
              <option value="validos">Sin rechazados</option>
              <option value="rechazados">Solo rechazados</option>
            </select>
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por número, cliente, local o motorizado"
            className="mb-3 h-11 w-full rounded-full border border-brand-sand bg-white px-4 text-sm outline-none focus:border-brand-kraft"
          />

          {all.length === 0 && <Notice>No hubo pedidos en este periodo.</Notice>}
          {all.length > 0 && shown.length === 0 && <Notice>Ningún pedido coincide con la búsqueda.</Notice>}

          {days.map((day) => {
            const ds = summarize(day.list);
            return (
              <div key={day.label} className="mb-4">
                {period !== "dia" && (
                  <div className="sticky top-0 z-10 -mx-1 mb-2 flex items-baseline justify-between bg-brand-cream/95 px-1 py-1 backdrop-blur">
                    <p className="text-sm font-bold">{day.label}</p>
                    <p className="text-sm">
                      <span className="text-brand-ink/50">{ds.count} ped. · </span>
                      <b>{money(ds.charged)}</b>
                    </p>
                  </div>
                )}
                <ul className="space-y-2">
                  {day.list.map((o) => (
                    <li key={o.number}>
                      <OrderLine order={o} open={open === o.number} onToggle={() => setOpen(open === o.number ? null : o.number)} />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-brand-sand p-2.5">
      <p className="text-[11px] font-semibold leading-tight text-brand-ink/60">{label}</p>
      <p className="font-display text-lg font-bold">{value}</p>
    </div>
  );
}

function OrderLine({ order: o, open, onToggle }: { order: Order; open: boolean; onToggle: () => void }) {
  const [stateLabel, stateClass] = STATE_LABEL[o.state];
  return (
    <div className={`rounded-2xl bg-white shadow-card ${o.state === "rechazado" ? "opacity-70" : ""}`}>
      <button type="button" onClick={onToggle} className="w-full p-3 text-left">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-bold">
              #PED-{o.number} <span className="font-normal text-brand-ink/50">· {hhmm(o.local.h, o.local.min)}</span>
            </p>
            <p className="truncate text-sm text-brand-ink/70">
              {o.customer} · {o.storeNames || "—"}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className={`font-display text-lg font-bold ${o.state === "rechazado" ? "line-through" : ""}`}>
              {money(o.state === "rechazado" ? o.stores.reduce((a, s) => a + Number(s.subtotal || 0), 0) : o.charged)}
            </p>
          </div>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
          <span className={`rounded-full px-2 py-0.5 font-bold ${stateClass}`}>{stateLabel}</span>
          {o.pay !== "otro" && <span className="rounded-full bg-brand-sand px-2 py-0.5 font-semibold">{PAY_LABEL[o.pay]}</span>}
          {o.rider && <span className="rounded-full bg-brand-sand px-2 py-0.5 font-semibold">🛵 {o.rider}</span>}
          <span className="ml-auto text-brand-ink/40">{open ? "▲" : "▼"}</span>
        </div>
      </button>
      {open && (
        <div className="border-t border-brand-sand px-3 pb-3 pt-2 text-sm">
          {o.stores.map((s, i) => (
            <div key={i} className="mb-2">
              <p className="flex justify-between font-bold">
                <span>
                  {s.name}
                  {s.status === "rechazado" && <span className="ml-1 text-xs text-red-600">(rechazado{s.reject_reason ? `: ${s.reject_reason}` : ""})</span>}
                </span>
                <span className={s.status === "rechazado" ? "text-brand-ink/40 line-through" : ""}>{money(Number(s.subtotal) || 0)}</span>
              </p>
              <ul className="text-brand-ink/70">
                {(s.items ?? []).map((it, j) => (
                  <li key={j} className="flex justify-between gap-2">
                    <span>
                      {it.quantity}× {it.name}
                    </span>
                    <span>{money((Number(it.price) || 0) * (Number(it.quantity) || 0))}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="space-y-0.5 border-t border-dashed border-brand-sand pt-2">
            <Row label="Productos" value={money(o.products)} />
            <Row label={`Envío${o.zone ? ` (${o.zone})` : ""}`} value={money(o.delivery)} />
            <Row label="Total cobrado" value={money(o.charged)} strong />
          </div>
          {o.state === "antiguo" && (
            <p className="mb-2 text-xs text-brand-ink/60">
              Pedido hecho antes del sistema de pedidos por local: no hay detalle de productos ni del envío.
            </p>
          )}
          {o.payNote && <p className="mt-2 text-xs text-brand-ink/60">💳 {o.payNote}</p>}
          {o.address && <p className="text-xs text-brand-ink/60">🏠 {o.address}</p>}
          <p className="text-xs text-brand-ink/50">
            {o.local.d}/{o.local.m + 1}/{o.local.y} · {hhmm(o.local.h, o.local.min)}
          </p>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <p className={`flex justify-between ${strong ? "font-bold" : ""}`}>
      <span>{label}</span>
      <span>{value}</span>
    </p>
  );
}
