"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { BUSINESS_GROUPS, kindInfo, kindsOf, readExtra, type BusinessKindInfo, type DishExtra, type PricedOption, type ProductField } from "@/data/menu";
import { useAuth } from "@/context/AuthContext";
import { useBusiness, type BusinessRow, type DishRow, type PromotionRow } from "@/lib/data";
import { db, friendlyError, uploadImage } from "@/lib/supabase";
import SmartImage from "@/components/SmartImage";
import Toast from "@/components/Toast";
import OrdersTab, { NewOrderBanner, useStoreOrders } from "@/components/OrdersTab";
import NotificationsTab from "@/components/NotificationsTab";
import { isOpenNow } from "@/lib/utils";
import { getCurrentPosition } from "@/lib/geo";
import OrderMap from "@/components/OrderMap";
import {
  Card,
  Field,
  LoadingScreen,
  Notice,
  PageTop,
  PrimaryButton,
  SecondaryButton,
  Select,
  Spinner,
  TextArea,
  TextInput,
} from "@/components/ui";

type Tab = "pedidos" | "local" | "menu" | "beneficios" | "avisos";
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const OTHER = "__otra__";

export default function BusinessPanel() {
  const auth = useAuth();
  const [queryId, setQueryId] = useState<string | null>(null);
  useEffect(() => {
    setQueryId(new URLSearchParams(window.location.search).get("id"));
  }, []);

  const isAdmin = auth.profile?.role === "admin";
  const businessId = isAdmin && queryId ? queryId : auth.businessId;
  const { business, loading, error, reload, setBusiness } = useBusiness(businessId);

  if (!auth.ready) return <LoadingScreen />;
  if (!auth.session) return <NeedLogin />;
  if (!businessId)
    return (
      <main className="page-enter px-4 pb-8 pt-4">
        <PageTop title="Mi negocio" />
        <Notice>
          {isAdmin ? "Elige un negocio desde el panel de administración." : "Tu cuenta es de cliente, no tiene un negocio."}
        </Notice>
      </main>
    );
  if (loading && !business) return <LoadingScreen text="Cargando tu negocio…" />;
  if (!business)
    return (
      <main className="page-enter px-4 pb-8 pt-4">
        <PageTop title="Mi negocio" />
        <Notice tone="error">{error ?? "No encontramos tu negocio."}</Notice>
      </main>
    );

  return <Workspace business={business} isAdmin={isAdmin} reload={reload} setBusiness={setBusiness} />;
}

function Workspace({
  business,
  isAdmin,
  reload,
  setBusiness,
}: {
  business: BusinessRow;
  isAdmin: boolean;
  reload: () => Promise<void>;
  setBusiness: (b: BusinessRow) => void;
}) {
  const [tab, setTab] = useState<Tab>("pedidos");
  const [toast, setToast] = useState<string | null>(null);
  const orders = useStoreOrders(business.id);

  return (
    <main className="page-enter px-4 pb-10 pt-4">
      <NameHeader business={business} back={isAdmin ? "/admin" : "/cuenta"} onSaved={setBusiness} notify={setToast} />

      <StatusBanner business={business} />
      <OpenSwitch business={business} onSaved={setBusiness} notify={setToast} />
      <HoursCard business={business} onSaved={setBusiness} notify={setToast} />
      {tab !== "pedidos" && <NewOrderBanner state={orders} onOpen={() => setTab("pedidos")} />}

      {/* Pestañas */}
      <div className="sticky top-0 z-20 -mx-4 mb-4 bg-brand-cream/95 px-4 py-2 backdrop-blur">
        <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-full bg-brand-sand p-1" role="tablist">
          {(
            [
              ["pedidos", orders.pending > 0 ? `Pedidos (${orders.pending})` : "Pedidos"],
              ["avisos", "🔔 Avisos"],
              ["menu", kindInfo(business.kind).menuTitle],
              ["beneficios", "Beneficios"],
              ["local", "Mi local"],
            ] as [Tab, string][]
          ).map(([t, label]) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`h-10 shrink-0 whitespace-nowrap rounded-full px-3 text-[13px] font-bold leading-tight transition ${
                tab === t ? "bg-white text-brand-cocoa shadow-card" : "text-brand-ink/60"
              } ${t === "pedidos" && orders.pending > 0 && tab !== t ? "text-brand-cocoa" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "pedidos" && (
        <OrdersTab state={orders} onSettings={() => setTab("avisos")} />
      )}
      {tab === "avisos" && (
        <NotificationsTab state={orders} business={business} onSaved={setBusiness} notify={setToast} />
      )}
      {tab === "menu" && <MenuTab business={business} reload={reload} notify={setToast} />}
      {tab === "beneficios" && <PromosTab business={business} reload={reload} notify={setToast} />}
      {tab === "local" && <LocalTab business={business} onSaved={setBusiness} notify={setToast} />}

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}

/* ----------------------------- ABIERTO / CERRADO ----------------------------- */

const DAY_OPTIONS = ["Lun a Dom", "Lun a Sáb", "Lun a Vie", "Mar a Dom", "Sáb y Dom"];
const ETA_OPTIONS = ["10-20 min", "20-30 min", "30-40 min", "40-60 min"];

/** Horario y entrega estimada: lo que el cliente ve en la página del local. Se guarda al instante. */
function HoursCard({
  business,
  onSaved,
  notify,
}: {
  business: BusinessRow;
  onSaved: (b: BusinessRow) => void;
  notify: (m: string) => void;
}) {
  const initialDays = DAY_OPTIONS.find((d) => business.schedule?.startsWith(d)) ?? "Lun a Dom";
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState(initialDays);
  const [from, setFrom] = useState(business.open_hour || "12:00");
  const [to, setTo] = useState(business.close_hour || "22:00");
  const [eta, setEta] = useState(business.delivery_time || "30-40 min");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function start() {
    setDays(DAY_OPTIONS.find((d) => business.schedule?.startsWith(d)) ?? "Lun a Dom");
    setFrom(business.open_hour || "12:00");
    setTo(business.close_hour || "22:00");
    setEta(business.delivery_time || "30-40 min");
    setError(null);
    setOpen(true);
  }

  async function save() {
    const cleanEta = eta.replace(/\s+/g, " ").trim().slice(0, 20);
    if (!/^\d{1,2}:\d{2}$/.test(from) || !/^\d{1,2}:\d{2}$/.test(to)) return setError("Elige la hora de apertura y de cierre.");
    if (cleanEta.length < 3) return setError("Escribe el tiempo de entrega. Ej: 20-30 min");
    const schedule = `${days} · ${from} – ${to}`;
    setBusy(true);
    setError(null);
    try {
      const rows = await db<BusinessRow[]>(`businesses?id=eq.${encodeURIComponent(business.id)}`, {
        method: "PATCH",
        body: { schedule, open_hour: from, close_hour: to, delivery_time: cleanEta },
        returnRows: true,
      });
      if (!rows[0]) throw new Error("No tienes permiso para cambiar este local.");
      onSaved({ ...business, schedule, open_hour: from, close_hour: to, delivery_time: cleanEta });
      setOpen(false);
      notify("✅ Horario y entrega actualizados. Los clientes ya lo ven así.");
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  const chip = (on: boolean) =>
    `min-h-11 rounded-full border-2 px-3 text-sm font-bold ${on ? "border-brand-cocoa bg-brand-cocoa text-white" : "border-brand-sand bg-white text-[#1D1D1F]"}`;

  if (!open) {
    return (
      <div className="mb-4 flex items-center gap-3 rounded-2xl bg-white p-3 text-[#1D1D1F] shadow-card">
        <div className="min-w-0 flex-1 text-sm">
          <p className="truncate">
            🕒 <b>{business.schedule || "Sin horario"}</b>
          </p>
          <p className="mt-0.5 truncate">
            🛵 Entrega estimada: <b>{business.delivery_time || "—"}</b>
          </p>
        </div>
        <button type="button" onClick={start} className="h-10 shrink-0 rounded-full bg-brand-sand px-4 text-sm font-bold text-brand-cocoa active:scale-95">
          Editar
        </button>
      </div>
    );
  }

  return (
    <div className="mb-4 space-y-4 rounded-2xl bg-white p-4 text-[#1D1D1F] shadow-card">
      <p className="font-display text-lg font-extrabold">Horario y entrega estimada</p>
      <div>
        <p className="mb-2 text-sm font-semibold">¿Qué días atiendes?</p>
        <div className="flex flex-wrap gap-2">
          {DAY_OPTIONS.map((d) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={chip(days === d)}>
              {d}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Abre a las">
          <TextInput type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Cierra a las">
          <TextInput type="time" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold">Entrega estimada</p>
        <div className="flex flex-wrap gap-2">
          {ETA_OPTIONS.map((o) => (
            <button key={o} type="button" aria-pressed={eta === o} onClick={() => setEta(o)} className={chip(eta === o)}>
              {o}
            </button>
          ))}
        </div>
        <TextInput className="mt-2" value={eta} onChange={(e) => setEta(e.target.value)} placeholder="O escribe otro: 15-25 min" aria-label="Entrega estimada" />
      </div>
      <p className="rounded-xl bg-brand-sand/60 p-3 text-sm">
        Así lo verán: <b>{days} · {from} – {to}</b> · Entrega <b>{eta}</b>
      </p>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex gap-2">
        <SecondaryButton type="button" onClick={() => setOpen(false)} className="flex-1">
          Cancelar
        </SecondaryButton>
        <PrimaryButton type="button" onClick={save} loading={busy} className="flex-1">
          Guardar
        </PrimaryButton>
      </div>
    </div>
  );
}

function OpenSwitch({
  business,
  onSaved,
  notify,
}: {
  business: BusinessRow;
  onSaved: (b: BusinessRow) => void;
  notify: (m: string) => void;
}) {
  const [saving, setSaving] = useState<string | null>(null);
  const mode = business.open_mode ?? "auto";
  const openBySchedule = isOpenNow({
    openHour: business.open_hour,
    closeHour: business.close_hour,
    openMode: "auto",
  } as Parameters<typeof isOpenNow>[0]);
  const open = mode === "abierto" || (mode === "auto" && openBySchedule);

  async function set(next: "auto" | "abierto" | "cerrado") {
    if (next === mode || saving) return;
    setSaving(next);
    try {
      const rows = await db<BusinessRow[]>(`businesses?id=eq.${encodeURIComponent(business.id)}`, {
        method: "PATCH",
        body: { open_mode: next },
        returnRows: true,
      });
      if (rows[0]) onSaved({ ...business, ...rows[0] });
      notify(
        next === "abierto"
          ? "Tu local aparece ABIERTO: ya recibes pedidos"
          : next === "cerrado"
            ? "Tu local aparece CERRADO: los clientes no pueden pedir"
            : "Abrirá y cerrará solo según tu horario",
      );
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setSaving(null);
    }
  }

  const options: [typeof mode, string][] = [
    ["abierto", "🟢 Abierto"],
    ["cerrado", "🔴 Cerrado"],
    ["auto", "🕒 Según horario"],
  ];

  return (
    <div className={`mb-3 rounded-2xl p-3 shadow-card ${open ? "bg-emerald-50" : "bg-zinc-100"}`}>
      <p className="mb-2 font-bold text-brand-ink">
        {open ? "🟢 Tu local está ABIERTO y recibe pedidos" : "🔴 Tu local está CERRADO, no recibe pedidos"}
      </p>
      <div className="grid grid-cols-3 gap-1 rounded-full bg-white p-1" role="radiogroup" aria-label="Estado del local">
        {options.map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => set(m)}
            className={`flex h-10 items-center justify-center gap-1 rounded-full px-1 text-[13px] font-bold transition ${
              mode === m
                ? m === "abierto"
                  ? "bg-emerald-500 text-white"
                  : m === "cerrado"
                    ? "bg-zinc-800 text-white"
                    : "bg-brand-cocoa text-white"
                : "text-brand-ink/70"
            }`}
          >
            {saving === m ? <Spinner /> : label}
          </button>
        ))}
      </div>
      {mode === "auto" && (
        <p className="mt-2 text-xs text-brand-ink/60">
          Horario: {business.open_hour} a {business.close_hour}. Cámbialo en «Mi local».
        </p>
      )}
    </div>
  );
}

function NeedLogin() {
  return (
    <main className="page-enter px-4 pb-8 pt-4">
      <PageTop title="Mi negocio" />
      <Card className="space-y-3">
        <p className="text-brand-ink/75">Inicia sesión con tu cuenta de negocio para editar tus productos y precios.</p>
        <Link href="/entrar" className="flex h-12 items-center justify-center rounded-full bg-brand-cocoa font-bold text-white">
          Iniciar sesión
        </Link>
      </Card>
    </main>
  );
}

function StatusBanner({ business }: { business: BusinessRow }) {
  if (business.status === "aprobado")
    return (
      <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-emerald-100 px-3 py-2 text-sm text-emerald-900">
        <span>✓ Tu negocio está publicado en Al Toque.</span>
        <Link href={`/local?id=${encodeURIComponent(business.id)}`} className="shrink-0 font-bold underline">
          Ver
        </Link>
      </div>
    );
  if (business.status === "rechazado")
    return (
      <div className="mb-3">
        <Notice tone="error">Tu negocio no fue aprobado. Escríbenos por WhatsApp para revisarlo.</Notice>
      </div>
    );
  return (
    <div className="mb-3">
      <Notice tone="warn">
        Tu negocio está <b>en revisión</b>. Ya puedes cargar tus productos y precios: aparecerá en la app cuando lo aprobemos.
      </Notice>
    </div>
  );
}

/* --------------------------------- MENÚ --------------------------------- */

function MenuTab({
  business,
  reload,
  notify,
}: {
  business: BusinessRow;
  reload: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const [editing, setEditing] = useState<DishRow | "new" | null>(null);
  const kind = kindInfo(business.kind);
  const dishes = [...(business.dishes ?? [])].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));

  if (editing)
    return (
      <DishForm
        kind={kind}
        businessId={business.id}
        dish={editing === "new" ? null : editing}
        nextSort={(dishes.length ? dishes[dishes.length - 1].sort : 0) + 10}
        onCancel={() => setEditing(null)}
        onSaved={async (msg) => {
          setEditing(null);
          notify(msg);
          await reload();
        }}
      />
    );

  return (
    <div className="space-y-3">
      <PrimaryButton type="button" onClick={() => setEditing("new")}>
        + Agregar {kind.item}
      </PrimaryButton>

      {dishes.length === 0 && <Notice>Todavía no tienes {kind.items}. Agrega el primero.</Notice>}

      <ul className="space-y-3">
        {dishes.map((d) => (
          <DishRowItem key={d.id} kind={kind} dish={d} onEdit={() => setEditing(d)} reload={reload} notify={notify} />
        ))}
      </ul>
    </div>
  );
}

function DishRowItem({
  kind,
  dish,
  onEdit,
  reload,
  notify,
}: {
  kind: BusinessKindInfo;
  dish: DishRow;
  onEdit: () => void;
  reload: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const [price, setPrice] = useState(Number(dish.price).toFixed(2));
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const changed = Number(price.replace(",", ".")) !== Number(dish.price);

  async function savePrice() {
    const value = Number(price.replace(",", "."));
    if (Number.isNaN(value) || value < 0) return notify("Escribe un precio válido");
    setBusy(true);
    try {
      await db(`dishes?id=eq.${dish.id}`, { method: "PATCH", body: { price: value } });
      notify("Precio actualizado");
      await reload();
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  async function toggle() {
    setBusy(true);
    try {
      await db(`dishes?id=eq.${dish.id}`, { method: "PATCH", body: { available: !dish.available } });
      notify(dish.available ? `${cap(kind.item)} ocultado` : `${cap(kind.item)} disponible`);
      await reload();
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  async function toggleSoldOut() {
    setBusy(true);
    try {
      await db(`dishes?id=eq.${dish.id}`, { method: "PATCH", body: { sold_out: !dish.sold_out } });
      notify(dish.sold_out ? `${cap(kind.item)} disponible otra vez` : `${cap(kind.item)} marcado como agotado`);
      await reload();
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await db(`dishes?id=eq.${dish.id}`, { method: "DELETE" });
      notify(`${cap(kind.item)} eliminado`);
      await reload();
    } catch (e) {
      notify(friendlyError(e));
      setBusy(false);
    }
  }

  return (
    <li className={`rounded-2xl bg-white p-3 shadow-card ${dish.available ? "" : "opacity-70"}`}>
      <div className="flex gap-3">
        <SmartImage src={dish.image} alt={dish.name} className="h-16 w-16 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">{dish.name}</p>
          <p className="text-xs text-brand-ink/60">
            {dish.category} · {!dish.available ? "Oculto" : dish.sold_out ? "Agotado" : "Disponible"}
          </p>
          {dish.sold_out && dish.available && (
            <span className="mt-1 inline-block rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">Agotado · los clientes no pueden pedirlo</span>
          )}
          <div className="mt-2 flex items-center gap-2">
            <label className="flex h-10 items-center rounded-xl border-2 border-brand-sand bg-white pl-2">
              <span className="text-brand-ink/60">$</span>
              <input
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                inputMode="decimal"
                aria-label={`Precio de ${dish.name}`}
                className="h-full w-20 bg-transparent px-1 text-base font-bold outline-none"
              />
            </label>
            {changed && (
              <button
                type="button"
                onClick={savePrice}
                disabled={busy}
                className="h-10 rounded-full bg-brand-cocoa px-3 text-sm font-bold text-white disabled:opacity-60"
              >
                Guardar
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <SecondaryButton type="button" onClick={onEdit}>
          Editar
        </SecondaryButton>
        <button
          type="button"
          onClick={toggleSoldOut}
          disabled={busy}
          className={`h-11 rounded-full px-4 text-sm font-bold disabled:opacity-60 ${
            dish.sold_out ? "bg-emerald-600 text-white" : "border-2 border-red-200 bg-white text-red-700"
          }`}
        >
          {dish.sold_out ? "✅ Ya hay" : "Agotado"}
        </button>
        <SecondaryButton type="button" onClick={toggle} disabled={busy}>
          {dish.available ? "Ocultar" : "Mostrar"}
        </SecondaryButton>
        {confirmDelete ? (
          <>
            <button
              type="button"
              onClick={remove}
              disabled={busy}
              className="h-11 rounded-full bg-red-600 px-4 text-sm font-bold text-white disabled:opacity-60"
            >
              Sí, eliminar
            </button>
            <SecondaryButton type="button" onClick={() => setConfirmDelete(false)}>
              No
            </SecondaryButton>
          </>
        ) : (
          <SecondaryButton type="button" onClick={() => setConfirmDelete(true)} className="!text-red-700">
            Eliminar
          </SecondaryButton>
        )}
      </div>
    </li>
  );
}

function DishForm({
  kind,
  businessId,
  dish,
  nextSort,
  onCancel,
  onSaved,
}: {
  kind: BusinessKindInfo;
  businessId: string;
  dish: DishRow | null;
  nextSort: number;
  onCancel: () => void;
  onSaved: (msg: string) => Promise<void>;
}) {
  const [name, setName] = useState(dish?.name ?? "");
  const [description, setDescription] = useState(dish?.description ?? "");
  const [price, setPrice] = useState(dish ? Number(dish.price).toFixed(2) : "");
  const initialCategory = dish?.category ?? kind.categories[0];
  const known = kind.categories.includes(initialCategory);
  const [category, setCategory] = useState(known ? initialCategory : OTHER);
  const [customCategory, setCustomCategory] = useState(known ? "" : initialCategory);
  const [image, setImage] = useState(dish?.image ?? "");
  const [extra, setExtra] = useState<DishExtra>(() => {
    const ex = readExtra(kind, dish?.extra);
    const out: DishExtra = {};
    for (const p of ex.priced) out[p.field.key] = p.options;
    for (const o of ex.options) out[o.field.key] = o.options;
    for (const t of ex.texts) out[t.field.key] = t.value;
    return out;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    // Limpia los campos propios y valida las opciones con precio
    const clean: DishExtra = {};
    for (const f of kind.fields) {
      const v = extra[f.key];
      if (f.type === "priced" && Array.isArray(v)) {
        const rows = (v as PricedOption[]).filter((o) => String(o.name ?? "").trim() || String(o.price ?? "").trim());
        for (const o of rows) {
          const pr = Number(String(o.price).replace(",", "."));
          if (!String(o.name ?? "").trim()) return setError(`Escribe el nombre de cada opción de «${f.label}».`);
          if (String(o.price).trim() === "" || Number.isNaN(pr) || pr < 0) return setError(`Escribe el precio de «${o.name}».`);
        }
        if (rows.length) clean[f.key] = rows.map((o) => ({ name: String(o.name).trim(), price: Number(String(o.price).replace(",", ".")) }));
      } else if (f.type === "options" && Array.isArray(v)) {
        const list = (v as string[]).map((x) => x.trim()).filter(Boolean);
        if (list.length) clean[f.key] = list;
      } else if (f.type === "text" && typeof v === "string" && v.trim()) {
        clean[f.key] = v.trim().slice(0, 60);
      }
    }
    const pricedLists = Object.entries(clean).filter(([k]) => kind.fields.find((f) => f.key === k)?.type === "priced");
    const minPriced = pricedLists.length ? Math.min(...pricedLists.flatMap(([, v]) => (v as PricedOption[]).map((o) => o.price))) : null;
    const value = minPriced ?? Number(price.replace(",", "."));
    if (name.trim().length < 2) return setError(`Escribe el nombre del ${kind.item}.`);
    if (minPriced === null && (!price || Number.isNaN(value) || value < 0)) return setError("Escribe un precio válido.");
    const finalCategory = category === OTHER ? customCategory.trim() : category;
    if (finalCategory.length < 2) return setError("Escribe el nombre de la categoría.");
    setBusy(true);
    setError(null);
    const body = { name: name.trim(), description: description.trim(), price: value, category: finalCategory, image, extra: clean };
    try {
      if (dish) await db(`dishes?id=eq.${dish.id}`, { method: "PATCH", body });
      else await db("dishes", { method: "POST", body: { ...body, business_id: businessId, sort: nextSort } });
      await onSaved(dish ? `${cap(kind.item)} actualizado` : `${cap(kind.item)} agregado`);
    } catch (err) {
      setError(friendlyError(err));
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="mb-3 font-display text-lg font-bold">{dish ? `Editar ${kind.item}` : `Nuevo ${kind.item}`}</h2>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <ImagePicker businessId={businessId} value={image} onChange={setImage} label={`Foto del ${kind.item}`} />
        <Field label="Nombre">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder={kind.itemExample} />
        </Field>
        <Field label="Descripción" hint={kind.group === "comida" ? "Ingredientes o tamaño. Corto y claro." : "Detalles importantes. Corto y claro."}>
          <TextArea value={description} onChange={(e) => setDescription(e.target.value)} placeholder={kind.itemDetail} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Precio ($)" hint={kind.fields.some((f) => f.type === "priced") ? "Si pones opciones con precio, se usa la más barata." : undefined}>
            <TextInput value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="4.50" />
          </Field>
          <Field label="Categoría">
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              {kind.categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value={OTHER}>Otra…</option>
            </Select>
          </Field>
        </div>
        {category === OTHER && (
          <Field label="Nombre de la categoría">
            <TextInput value={customCategory} onChange={(e) => setCustomCategory(e.target.value)} placeholder="Ej: Promociones" />
          </Field>
        )}
        {kind.fields.length > 0 && (
          <div className="space-y-4 rounded-2xl border-2 border-dashed border-brand-sand p-3">
            <p className="text-sm font-bold text-brand-ink">Detalles para {kind.plural.toLowerCase()}</p>
            {kind.fields.map((f) => (
              <ExtraFieldEditor key={f.key} field={f} value={extra[f.key]} onChange={(v) => setExtra((x) => ({ ...x, [f.key]: v }))} />
            ))}
          </div>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex gap-2">
          <SecondaryButton type="button" onClick={onCancel} className="flex-1">
            Cancelar
          </SecondaryButton>
          <PrimaryButton type="submit" loading={busy} className="flex-[2]">
            Guardar
          </PrimaryButton>
        </div>
      </form>
    </Card>
  );
}

/** Editor de un campo propio del tipo de negocio (tamaños con precio, tallas, contenido…). */
function ExtraFieldEditor({
  field,
  value,
  onChange,
}: {
  field: ProductField;
  value: DishExtra[string] | undefined;
  onChange: (v: DishExtra[string]) => void;
}) {
  const [draft, setDraft] = useState("");
  if (field.type === "text") {
    return (
      <Field label={field.label} hint={field.hint}>
        <TextInput
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.suggestions[0] ? `Ej: ${field.suggestions[0]}` : ""}
        />
      </Field>
    );
  }
  if (field.type === "options") {
    const list = Array.isArray(value) ? (value as string[]) : [];
    const toggle = (o: string) => onChange(list.includes(o) ? list.filter((x) => x !== o) : [...list, o]);
    const add = () => {
      const v = draft.trim();
      if (v && !list.includes(v)) onChange([...list, v]);
      setDraft("");
    };
    const all = [...field.suggestions, ...list.filter((x) => !field.suggestions.includes(x))];
    return (
      <div>
        <p className="text-sm font-semibold text-brand-ink">{field.label}</p>
        <p className="mb-2 text-xs text-brand-ink/60">{field.hint} Toca para marcar las que tienes.</p>
        <div className="flex flex-wrap gap-2">
          {all.map((o) => {
            const on = list.includes(o);
            return (
              <button
                key={o}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(o)}
                className={`min-h-10 rounded-full border-2 px-3 text-sm font-bold ${on ? "border-brand-cocoa bg-brand-cocoa text-white" : "border-brand-sand bg-white text-brand-ink"}`}
              >
                {on ? "✓ " : ""}
                {o}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex gap-2">
          <TextInput value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Agregar otra…" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
          <SecondaryButton type="button" onClick={add} className="shrink-0 px-4">
            Agregar
          </SecondaryButton>
        </div>
      </div>
    );
  }
  // priced: opciones con su precio
  const rows = Array.isArray(value) ? (value as unknown as { name: string; price: string | number }[]) : [];
  const set = (i: number, k: "name" | "price", v: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)) as unknown as PricedOption[]);
  const unused = field.suggestions.filter((sg) => !rows.some((r) => r.name === sg));
  return (
    <div>
      <p className="text-sm font-semibold text-brand-ink">{field.label}</p>
      <p className="mb-2 text-xs text-brand-ink/60">{field.hint}</p>
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-2">
            <TextInput value={r.name} onChange={(e) => set(i, "name", e.target.value)} placeholder="Nombre" aria-label="Nombre de la opción" />
            <TextInput value={String(r.price ?? "")} onChange={(e) => set(i, "price", e.target.value)} inputMode="decimal" placeholder="$" aria-label={`Precio de ${r.name || "la opción"}`} className="w-24 shrink-0" />
            <button type="button" aria-label={`Quitar ${r.name || "opción"}`} onClick={() => onChange(rows.filter((_, j) => j !== i) as unknown as PricedOption[])} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-red-700 shadow-card">
              ✕
            </button>
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {unused.map((sg) => (
          <button key={sg} type="button" onClick={() => onChange([...rows, { name: sg, price: "" }] as unknown as PricedOption[])} className="min-h-10 rounded-full border-2 border-dashed border-brand-kraft px-3 text-sm font-bold text-brand-cocoa">
            + {sg}
          </button>
        ))}
        <button type="button" onClick={() => onChange([...rows, { name: "", price: "" }] as unknown as PricedOption[])} className="min-h-10 rounded-full border-2 border-dashed border-brand-kraft px-3 text-sm font-bold text-brand-cocoa">
          + Otra opción
        </button>
      </div>
    </div>
  );
}

/* ------------------------------ BENEFICIOS ------------------------------ */

function PromosTab({
  business,
  reload,
  notify,
}: {
  business: BusinessRow;
  reload: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const promos = business.promotions ?? [];

  async function add(e: FormEvent) {
    e.preventDefault();
    if (title.trim().length < 3) return notify("Escribe el beneficio");
    setBusy(true);
    try {
      await db("promotions", {
        method: "POST",
        body: { business_id: business.id, title: title.trim(), description: description.trim() },
      });
      setTitle("");
      setDescription("");
      notify("Beneficio agregado");
      await reload();
    } catch (err) {
      notify(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function update(p: PromotionRow, body: Partial<PromotionRow>, msg: string) {
    try {
      await db(`promotions?id=eq.${p.id}`, { method: "PATCH", body });
      notify(msg);
      await reload();
    } catch (err) {
      notify(friendlyError(err));
    }
  }

  async function remove(p: PromotionRow) {
    try {
      await db(`promotions?id=eq.${p.id}`, { method: "DELETE" });
      notify("Beneficio eliminado");
      await reload();
    } catch (err) {
      notify(friendlyError(err));
    }
  }

  return (
    <div className="space-y-3">
      <Card>
        <h2 className="mb-1 font-display text-lg font-bold">Nuevo beneficio</h2>
        <p className="mb-3 text-sm text-brand-ink/65">Aparece en tu página para atraer clientes.</p>
        <form onSubmit={add} className="space-y-3" noValidate>
          <Field label="Beneficio">
            <TextInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="2x1 en hamburguesas los martes" />
          </Field>
          <Field label="Detalle (opcional)">
            <TextInput value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Válido de 17:00 a 20:00." />
          </Field>
          <PrimaryButton type="submit" loading={busy}>
            Agregar beneficio
          </PrimaryButton>
        </form>
      </Card>

      {promos.length === 0 && <Notice>Aún no tienes beneficios publicados.</Notice>}
      <ul className="space-y-3">
        {promos.map((p) => (
          <li key={p.id} className={`rounded-2xl bg-white p-3 shadow-card ${p.active ? "" : "opacity-70"}`}>
            <p className="font-semibold">{p.title}</p>
            {p.description && <p className="text-sm text-brand-ink/65">{p.description}</p>}
            <p className="mt-1 text-xs text-brand-ink/50">{p.active ? "Visible para clientes" : "Pausado"}</p>
            <div className="mt-2 flex gap-2">
              <SecondaryButton type="button" onClick={() => update(p, { active: !p.active }, p.active ? "Beneficio pausado" : "Beneficio activo")}>
                {p.active ? "Pausar" : "Activar"}
              </SecondaryButton>
              <SecondaryButton type="button" onClick={() => remove(p)} className="!text-red-700">
                Eliminar
              </SecondaryButton>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------- MI LOCAL ------------------------------- */

/** Encabezado del panel: nombre del local con botón para cambiarlo. */
function NameHeader({
  business,
  back,
  onSaved,
  notify,
}: {
  business: BusinessRow;
  back: string;
  onSaved: (b: BusinessRow) => void;
  notify: (m: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(business.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) setName(business.name);
  }, [business.name, editing]);

  async function save(e: FormEvent) {
    e.preventDefault();
    const clean = name.replace(/\s+/g, " ").trim();
    if (clean.length < 2) return setError("Escribe al menos 2 letras.");
    if (clean.length > 40) return setError("Máximo 40 caracteres.");
    if (clean === business.name) return setEditing(false);
    setBusy(true);
    setError(null);
    try {
      const rows = await db<BusinessRow[]>(`businesses?id=eq.${encodeURIComponent(business.id)}`, {
        method: "PATCH",
        body: { name: clean },
        returnRows: true,
      });
      if (!rows[0]) throw new Error("No tienes permiso para cambiar este local.");
      onSaved({ ...business, name: rows[0].name });
      setEditing(false);
      notify("✅ Nombre actualizado. Los clientes ya lo ven así.");
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-4">
      <div className="flex items-center gap-3">
        <Link
          href={back}
          aria-label="Volver"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-brand-cocoa shadow-card active:scale-95"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
        <ProfilePhoto business={business} onSaved={onSaved} notify={notify} />
        {!editing ? (
          <>
            <h1 className="min-w-0 flex-1 break-words font-display text-2xl font-extrabold leading-tight text-brand-ink">
              {business.name}
            </h1>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setEditing(true);
              }}
              className="flex h-10 shrink-0 items-center gap-1 rounded-full bg-white px-3 text-sm font-bold text-brand-cocoa shadow-card active:scale-95"
              aria-label="Cambiar el nombre del local"
            >
              ✏️ <span className="hidden min-[360px]:inline">Nombre</span>
            </button>
          </>
        ) : (
          <form onSubmit={save} className="flex min-w-0 flex-1 items-center gap-2" noValidate>
            <input
              autoFocus
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              aria-label="Nombre del local"
              className="h-11 min-w-0 flex-1 rounded-xl border-2 border-brand-cocoa bg-white px-3 font-display text-lg font-bold outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="flex h-11 shrink-0 items-center justify-center rounded-full bg-brand-cocoa px-4 text-sm font-bold text-white active:scale-95 disabled:opacity-60"
            >
              {busy ? <Spinner /> : "Guardar"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              aria-label="Cancelar"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-lg font-bold text-brand-ink/60 shadow-card"
            >
              ✕
            </button>
          </form>
        )}
      </div>
      {error && <p className="mt-2 text-sm font-semibold text-red-600">{error}</p>}
    </div>
  );
}

/** Foto de perfil del local: se toca, se elige la imagen y se guarda al instante. */
function ProfilePhoto({
  business,
  onSaved,
  notify,
}: {
  business: BusinessRow;
  onSaved: (b: BusinessRow) => void;
  notify: (m: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return notify("Elige una imagen (JPG o PNG).");
    if (file.size > 5 * 1024 * 1024) return notify("La imagen pesa más de 5 MB.");
    setBusy(true);
    try {
      const url = await uploadImage(business.id, file);
      const rows = await db<BusinessRow[]>(`businesses?id=eq.${encodeURIComponent(business.id)}`, {
        method: "PATCH",
        body: { image: url },
        returnRows: true,
      });
      if (!rows[0]) throw new Error("No tienes permiso para cambiar este local.");
      onSaved({ ...business, image: url });
      notify("✅ Foto de perfil actualizada.");
    } catch (err) {
      notify(friendlyError(err));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => input.current?.click()}
        aria-label="Cambiar la foto de perfil del local"
        className="relative h-14 w-14 shrink-0 rounded-full bg-white shadow-card active:scale-95"
      >
        <SmartImage key={business.image} src={business.image} alt={`Foto de ${business.name}`} placeholderLabel="Foto" className="h-full w-full rounded-full" />
        <span
          aria-hidden="true"
          className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-brand-cocoa text-[12px] text-white ring-2 ring-white"
        >
          {busy ? <Spinner /> : "📷"}
        </span>
      </button>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </>
  );
}

function LocalTab({
  business,
  onSaved,
  notify,
}: {
  business: BusinessRow;
  onSaved: (b: BusinessRow) => void;
  notify: (m: string) => void;
}) {
  const [form, setForm] = useState({
    kind: kindInfo(business.kind).id as string,
    name: business.name,
    description: business.description,
    image: business.image,
    phone: business.phone,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  // Si la foto se cambió desde el encabezado, este formulario no la pisa al guardar
  useEffect(() => {
    setForm((f) => ({ ...f, image: business.image }));
  }, [business.image]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form.name.trim().length < 2) return setError("Escribe el nombre del negocio.");
    setBusy(true);
    setError(null);
    try {
      const rows = await db<BusinessRow[]>(`businesses?id=eq.${business.id}`, {
        method: "PATCH",
        body: {
          ...form,
          name: form.name.trim(),
          description: form.description.trim(),
        },
        returnRows: true,
      });
      if (rows[0]) onSaved({ ...business, ...rows[0], dishes: business.dishes, promotions: business.promotions });
      notify("Datos guardados");
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
    <LocationCard business={business} onSaved={onSaved} notify={notify} />
    <Card>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <ImagePicker businessId={business.id} value={form.image} onChange={set("image")} label="Foto o logo del local" wide />
        <Field label="Tipo de negocio">
          <Select value={form.kind} onChange={(e) => set("kind")(e.target.value)}>
            {BUSINESS_GROUPS.map((g) => (
              <optgroup key={g.id} label={g.label}>
                {kindsOf(g.id).map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.emoji} {k.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label="Nombre del negocio">
          <TextInput value={form.name} onChange={(e) => set("name")(e.target.value)} />
        </Field>
        <Field label="Descripción corta" hint={`Ej: ${kindInfo(form.kind).about}`}>
          <TextArea value={form.description} onChange={(e) => set("description")(e.target.value)} />
        </Field>
        <Field label="Celular del negocio">
          <TextInput value={form.phone} onChange={(e) => set("phone")(e.target.value)} type="tel" inputMode="tel" />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
        <PrimaryButton type="submit" loading={busy}>
          Guardar cambios
        </PrimaryButton>
      </form>
    </Card>
    </div>
  );
}

/** Ubicación del local para el mapa que ve el cliente. */
function LocationCard({
  business,
  onSaved,
  notify,
}: {
  business: BusinessRow;
  onSaved: (b: BusinessRow) => void;
  notify: (m: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const has = business.lat != null && business.lng != null;

  async function useHere() {
    setBusy(true);
    const p = await getCurrentPosition();
    if (!p) {
      setBusy(false);
      notify("No pudimos ver tu ubicación. Activa el GPS y da permiso.");
      return;
    }
    try {
      const rows = await db<BusinessRow[]>(`businesses?id=eq.${encodeURIComponent(business.id)}`, {
        method: "PATCH",
        body: { lat: p.lat, lng: p.lng },
        returnRows: true,
      });
      if (rows[0]) onSaved({ ...business, lat: rows[0].lat, lng: rows[0].lng });
      notify("Ubicación del local guardada");
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-2">
      <h2 className="font-display text-lg font-bold">📍 Ubicación del local</h2>
      <p className="text-sm text-brand-ink/70">
        {has
          ? "Tus clientes ven tu local en el mapa de su pedido."
          : "Párate en tu local y toca el botón: así tus clientes ven en el mapa desde dónde sale su pedido."}
      </p>
      {has && (
        <OrderMap points={[{ kind: "tienda", lat: business.lat!, lng: business.lng!, label: business.name }]} height={180} />
      )}
      <SecondaryButton className="w-full" onClick={useHere} disabled={busy}>
        {busy ? <Spinner /> : "📍"} {has ? "Actualizar con mi ubicación actual" : "Usar mi ubicación actual"}
      </SecondaryButton>
    </Card>
  );
}

/* ------------------------------ SUBIR FOTOS ----------------------------- */

function ImagePicker({
  businessId,
  value,
  onChange,
  label,
  wide = false,
}: {
  businessId: string;
  value: string;
  onChange: (url: string) => void;
  label: string;
  wide?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Elige una imagen (JPG o PNG).");
    if (file.size > 5 * 1024 * 1024) return setError("La imagen pesa más de 5 MB.");
    setBusy(true);
    setError(null);
    try {
      onChange(await uploadImage(businessId, file));
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <span className="mb-1 block text-sm font-semibold text-brand-ink">{label}</span>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={`relative block w-full overflow-hidden rounded-xl border-2 border-dashed border-brand-kraft ${wide ? "h-36" : "h-32"}`}
      >
        <SmartImage key={value} src={value} alt={label} placeholderLabel="Toca para subir una foto" className="h-full w-full" />
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center gap-2 bg-white/80 font-semibold text-brand-cocoa">
            <Spinner /> Subiendo…
          </span>
        )}
      </button>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      <div className="mt-1 flex items-center justify-between text-xs">
        <span className="text-brand-ink/60">JPG o PNG, máximo 5 MB.</span>
        {value && (
          <button type="button" onClick={() => onChange("")} className="font-semibold text-red-700">
            Quitar foto
          </button>
        )}
      </div>
      {error && <span className="mt-1 block text-xs font-semibold text-red-700">{error}</span>}
    </div>
  );
}

