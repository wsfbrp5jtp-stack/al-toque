"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { BUSINESS_KINDS, kindInfo, type BusinessKindInfo } from "@/data/menu";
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
      <DeliveryTimeCard business={business} isAdmin={isAdmin} onSaved={setBusiness} notify={setToast} />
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
        <OrdersTab state={orders} deliveryTime={business.delivery_time} onSettings={() => setTab("avisos")} />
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

/** Tiempos de entrega listos para tocar (en minutos). */
const DELIVERY_PRESETS: [number, number][] = [
  [15, 25],
  [20, 30],
  [25, 35],
  [30, 40],
  [40, 50],
  [45, 60],
];

/** Lee "25-35 min" (o "30 min") y devuelve [25, 35]. */
function parseDeliveryTime(text: string): [number, number] | null {
  const nums = (text.match(/\d+/g) ?? []).map(Number).filter((n) => n > 0);
  if (nums.length === 0) return null;
  const a = nums[0];
  const b = nums[1] ?? nums[0];
  return [Math.min(a, b), Math.max(a, b)];
}

function formatDeliveryTime(min: number, max: number) {
  return min === max ? `${min} min` : `${min}-${max} min`;
}

/**
 * Tiempo de entrega del local. El local lo elige UNA sola vez y queda fijo;
 * después solo el administrador puede cambiarlo (también lo protege la base de datos).
 */
function DeliveryTimeCard({
  business,
  isAdmin,
  onSaved,
  notify,
}: {
  business: BusinessRow;
  isAdmin: boolean;
  onSaved: (b: BusinessRow) => void;
  notify: (m: string) => void;
}) {
  const current = business.delivery_time || "";
  const locked = !!business.delivery_time_locked;
  const canEdit = isAdmin || !locked;
  const parsed = parseDeliveryTime(current);
  const [open, setOpen] = useState(false);
  const [min, setMin] = useState(String(parsed?.[0] ?? 25));
  const [max, setMax] = useState(String(parsed?.[1] ?? 35));
  const [pending, setPending] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const p = parseDeliveryTime(business.delivery_time || "");
    if (p) {
      setMin(String(p[0]));
      setMax(String(p[1]));
    }
  }, [business.delivery_time]);

  async function patch(body: Record<string, unknown>, okMsg: string) {
    setSaving(true);
    setError(null);
    try {
      const rows = await db<BusinessRow[]>(`businesses?id=eq.${encodeURIComponent(business.id)}`, {
        method: "PATCH",
        body,
        returnRows: true,
      });
      if (!rows[0]) throw new Error("No tienes permiso para cambiar este local.");
      onSaved({ ...business, ...rows[0], dishes: business.dishes, promotions: business.promotions });
      setOpen(false);
      setPending(null);
      notify(okMsg);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  /** El admin guarda directo; el local primero confirma porque es una sola vez. */
  function choose(text: string) {
    if (saving) return;
    setError(null);
    if (isAdmin) {
      if (text === current) return setOpen(false);
      patch({ delivery_time: text }, `⏱️ Tiempo de entrega: ${text}.`);
    } else {
      setPending(text);
    }
  }

  function chooseCustom(e: FormEvent) {
    e.preventDefault();
    const a = Number(min);
    const b = Number(max);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 5 || b < 5) return setError("Escribe minutos válidos (5 o más).");
    if (a > 180 || b > 180) return setError("Máximo 180 minutos.");
    if (a > b) return setError("El primer número debe ser menor o igual al segundo.");
    choose(formatDeliveryTime(Math.round(a), Math.round(b)));
  }

  return (
    <div className="mb-3 rounded-2xl bg-white p-3 shadow-card">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-sand text-xl">
          {locked ? "🔒" : "⏱️"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-brand-ink/60">Tiempo de entrega que ven los clientes</p>
          <p className="font-display text-lg font-extrabold text-brand-ink">{current || "Sin definir"}</p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setPending(null);
              setOpen((v) => !v);
            }}
            aria-expanded={open}
            className="h-10 shrink-0 rounded-full bg-brand-sand px-4 text-sm font-bold text-brand-cocoa active:scale-95"
          >
            {open ? "Cerrar" : isAdmin ? "Cambiar" : "Elegir"}
          </button>
        )}
      </div>

      {locked && !isAdmin && (
        <p className="mt-2 text-xs text-brand-ink/60">Ya quedó fijado. Si necesitas cambiarlo, escríbele a Al Toque.</p>
      )}
      {!locked && !isAdmin && !open && (
        <p className="mt-2 text-xs text-brand-ink/60">Puedes elegirlo una sola vez. Después queda fijo.</p>
      )}
      {isAdmin && locked && !open && (
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="text-xs text-brand-ink/60">🔒 El local ya lo fijó.</p>
          <button
            type="button"
            disabled={saving}
            onClick={() => patch({ delivery_time_locked: false }, "🔓 El local puede elegir su tiempo otra vez.")}
            className="h-9 rounded-full bg-brand-sand px-3 text-xs font-bold text-brand-cocoa active:scale-95"
          >
            🔓 Dejar que lo elija otra vez
          </button>
        </div>
      )}

      {open && canEdit && !pending && (
        <div className="mt-3 space-y-3 border-t border-black/5 pt-3">
          <p className="text-sm text-brand-ink/70">
            {isAdmin
              ? "Como administrador puedes cambiarlo cuando quieras."
              : "Elige con cuidado: solo puedes fijarlo una vez."}
          </p>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tiempo de entrega">
            {DELIVERY_PRESETS.map(([a, b]) => {
              const text = formatDeliveryTime(a, b);
              const active = text === current;
              return (
                <button
                  key={text}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={saving}
                  onClick={() => choose(text)}
                  className={`flex h-11 items-center justify-center rounded-xl text-sm font-bold transition active:scale-95 ${
                    active ? "bg-brand-cocoa text-white" : "bg-brand-sand text-brand-ink"
                  }`}
                >
                  {text}
                </button>
              );
            })}
          </div>
          <form onSubmit={chooseCustom} className="flex items-end gap-2" noValidate>
            <label className="flex-1">
              <span className="mb-1 block text-xs font-semibold text-brand-ink/60">Desde (min)</span>
              <TextInput type="number" inputMode="numeric" min={5} max={180} value={min} onChange={(e) => setMin(e.target.value)} />
            </label>
            <label className="flex-1">
              <span className="mb-1 block text-xs font-semibold text-brand-ink/60">Hasta (min)</span>
              <TextInput type="number" inputMode="numeric" min={5} max={180} value={max} onChange={(e) => setMax(e.target.value)} />
            </label>
            <button
              type="submit"
              disabled={saving}
              className="h-12 shrink-0 rounded-xl bg-brand-cocoa px-4 text-sm font-bold text-white active:scale-95"
            >
              {saving ? <Spinner /> : "Guardar"}
            </button>
          </form>
        </div>
      )}

      {pending && !isAdmin && (
        <div className="mt-3 space-y-3 rounded-xl bg-brand-sand p-3">
          <p className="text-sm font-bold text-brand-ink">
            ¿Fijar tu tiempo de entrega en {pending}?
          </p>
          <p className="text-sm text-brand-ink/70">Después ya no podrás cambiarlo tú. Solo Al Toque podrá modificarlo.</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setPending(null)}
              className="h-11 rounded-xl bg-white text-sm font-bold text-brand-ink active:scale-95"
            >
              Volver
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => patch({ delivery_time: pending }, `🔒 Tiempo de entrega fijado: ${pending}.`)}
              className="flex h-11 items-center justify-center rounded-xl bg-brand-cocoa text-sm font-bold text-white active:scale-95"
            >
              {saving ? <Spinner /> : "Sí, fijarlo"}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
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
            {dish.category} · {dish.available ? "Disponible" : "Oculto"}
          </p>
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = Number(price.replace(",", "."));
    if (name.trim().length < 2) return setError(`Escribe el nombre del ${kind.item}.`);
    if (!price || Number.isNaN(value) || value < 0) return setError("Escribe un precio válido.");
    const finalCategory = category === OTHER ? customCategory.trim() : category;
    if (finalCategory.length < 2) return setError("Escribe el nombre de la categoría.");
    setBusy(true);
    setError(null);
    const body = { name: name.trim(), description: description.trim(), price: value, category: finalCategory, image };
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
        <Field label="Descripción" hint={kind.id === "restaurante" ? "Ingredientes o tamaño. Corto y claro." : "Marca, tamaño o presentación. Corto y claro."}>
          <TextArea value={description} onChange={(e) => setDescription(e.target.value)} placeholder={kind.itemDetail} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Precio ($)">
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
    schedule: business.schedule,
    open_hour: business.open_hour,
    close_hour: business.close_hour,
    phone: business.phone,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form.name.trim().length < 2) return setError("Escribe el nombre del negocio.");
    setBusy(true);
    setError(null);
    try {
      const rows = await db<BusinessRow[]>(`businesses?id=eq.${business.id}`, {
        method: "PATCH",
        body: { ...form, name: form.name.trim(), description: form.description.trim() },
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
            {BUSINESS_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nombre del negocio">
          <TextInput value={form.name} onChange={(e) => set("name")(e.target.value)} />
        </Field>
        <Field label="Descripción corta" hint={`Ej: ${kindInfo(form.kind).about}`}>
          <TextArea value={form.description} onChange={(e) => set("description")(e.target.value)} />
        </Field>
        <Field label="Horario (texto que ven los clientes)">
          <TextInput value={form.schedule} onChange={(e) => set("schedule")(e.target.value)} placeholder="Lun a Dom · 12:00 – 22:00" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Abre a las">
            <TextInput type="time" value={form.open_hour} onChange={(e) => set("open_hour")(e.target.value)} />
          </Field>
          <Field label="Cierra a las">
            <TextInput type="time" value={form.close_hour} onChange={(e) => set("close_hour")(e.target.value)} />
          </Field>
        </div>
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

