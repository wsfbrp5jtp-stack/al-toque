"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import type { BusinessRow } from "@/lib/data";
import { kindInfo } from "@/data/menu";
import KindIcon from "@/components/KindIcon";
import { db, friendlyError } from "@/lib/supabase";
import Toast from "@/components/Toast";
import AdminOrders from "@/components/AdminOrders";
import { Card, LoadingScreen, Notice, PageTop, SecondaryButton } from "@/components/ui";

type Status = BusinessRow["status"];

const TABS: [Status, string][] = [
  ["pendiente", "Por aprobar"],
  ["aprobado", "Publicados"],
  ["rechazado", "Rechazados"],
];

export default function AdminPanel() {
  const auth = useAuth();
  const [rows, setRows] = useState<BusinessRow[] | null>(null);
  const [tab, setTab] = useState<Status>("pendiente");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [section, setSection] = useState<"pedidos" | "negocios">("pedidos");
  const isAdmin = auth.profile?.role === "admin";

  const load = useCallback(async () => {
    try {
      setRows(
        await db<BusinessRow[]>("businesses?select=*,dishes(id),promotions(id)&order=created_at.desc")
      );
      setError(null);
    } catch (e) {
      setError(friendlyError(e));
    }
  }, []);

  useEffect(() => {
    if (isAdmin) load();
  }, [isAdmin, load]);

  if (!auth.ready) return <LoadingScreen />;
  if (!isAdmin)
    return (
      <main className="page-enter px-4 pb-8 pt-4">
        <PageTop title="Administración" />
        <Notice tone="error">Esta sección es solo para el administrador de Al Toque.</Notice>
      </main>
    );

  async function setStatus(b: BusinessRow, status: Status) {
    try {
      await db(`businesses?id=eq.${encodeURIComponent(b.id)}`, { method: "PATCH", body: { status } });
      setToast(status === "aprobado" ? `${b.name} publicado` : status === "rechazado" ? `${b.name} rechazado` : "Actualizado");
      await load();
    } catch (e) {
      setToast(friendlyError(e));
    }
  }

  const list = (rows ?? []).filter((b) => b.status === tab);
  const count = (s: Status) => (rows ?? []).filter((b) => b.status === s).length;

  return (
    <main className="page-enter px-4 pb-10 pt-4">
      <PageTop title="Administración" back="/cuenta" />

      <div className="mb-4 grid grid-cols-2 gap-2">
        {(
          [
            ["pedidos", "📊 Pedidos y ventas"],
            ["negocios", `🏪 Negocios${count("pendiente") ? ` (${count("pendiente")})` : ""}`],
          ] as const
        ).map(([s, l]) => (
          <button
            key={s}
            type="button"
            onClick={() => setSection(s)}
            className={`h-12 rounded-2xl text-sm font-bold transition ${
              section === s ? "bg-brand-cocoa text-white shadow-float" : "bg-white text-brand-ink/70 shadow-card"
            }`}
          >
            {l}
          </button>
        ))}
      </div>

      {section === "pedidos" ? (
        <AdminOrders />
      ) : (
      <>
      <RidersAdmin notify={setToast} />

      <div className="mb-4 grid grid-cols-3 rounded-full bg-brand-sand p-1" role="tablist">
        {TABS.map(([s, label]) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={tab === s}
            onClick={() => setTab(s)}
            className={`h-10 rounded-full px-1 text-[13px] font-bold transition ${
              tab === s ? "bg-white text-brand-cocoa shadow-card" : "text-brand-ink/60"
            }`}
          >
            {label} {rows && <span className="opacity-70">({count(s)})</span>}
          </button>
        ))}
      </div>

      {error && <Notice tone="error">{error}</Notice>}
      {!rows && !error && <LoadingScreen />}
      {rows && list.length === 0 && (
        <Notice>{tab === "pendiente" ? "No hay negocios esperando aprobación." : "No hay negocios aquí."}</Notice>
      )}

      <ul className="space-y-3">
        {list.map((b) => (
          <li key={b.id}>
            <Card>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-lg font-bold leading-tight">{b.name}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-brand-cocoa">
                    <KindIcon kind={kindInfo(b.kind).id} size={14} /> {kindInfo(b.kind).label}
                  </p>
                  <p className="text-xs text-brand-ink/60">
                    Registrado el {new Date(b.created_at).toLocaleDateString("es-EC")} · {b.dishes?.length ?? 0}{" "}
                    {kindInfo(b.kind).items} ·{" "}
                    {b.promotions?.length ?? 0} beneficios
                  </p>
                </div>
              </div>
              <div className="mt-2 space-y-0.5 text-sm">
                {b.contact_email && <p className="truncate">✉ {b.contact_email}</p>}
                {b.phone && (
                  <p>
                    ☎{" "}
                    <a className="font-semibold text-brand-cocoa underline" href={`https://wa.me/593${b.phone.replace(/\D/g, "").replace(/^0/, "")}`}>
                      {b.phone}
                    </a>
                  </p>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {b.status !== "aprobado" && (
                  <button
                    type="button"
                    onClick={() => setStatus(b, "aprobado")}
                    className="h-11 rounded-full bg-emerald-600 px-4 text-sm font-bold text-white active:scale-95"
                  >
                    Aprobar
                  </button>
                )}
                {b.status !== "rechazado" && (
                  <SecondaryButton type="button" onClick={() => setStatus(b, "rechazado")} className="!text-red-700">
                    {b.status === "aprobado" ? "Despublicar" : "Rechazar"}
                  </SecondaryButton>
                )}
                <Link
                  href={`/negocio?id=${encodeURIComponent(b.id)}`}
                  className="flex h-11 items-center rounded-full bg-brand-sand px-4 text-sm font-bold text-brand-cocoa"
                >
                  Editar productos
                </Link>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      </>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}

/* ------------------------------ MOTORIZADOS ------------------------------ */

interface RiderRow {
  id: string;
  full_name: string;
  phone: string;
  rider_approved: boolean;
  created_at: string;
}

function RidersAdmin({ notify }: { notify: (m: string) => void }) {
  const [rows, setRows] = useState<RiderRow[] | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(
        await db<RiderRow[]>("profiles?role=eq.motorizado&select=id,full_name,phone,rider_approved,created_at&order=created_at.desc"),
      );
    } catch (e) {
      notify(friendlyError(e));
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  async function setApproved(r: RiderRow, v: boolean) {
    try {
      await db(`profiles?id=eq.${r.id}`, { method: "PATCH", body: { rider_approved: v } });
      notify(v ? `${r.full_name} ya puede hacer entregas` : `${r.full_name} desactivado`);
      load();
    } catch (e) {
      notify(friendlyError(e));
    }
  }

  const pending = (rows ?? []).filter((r) => !r.rider_approved).length;

  return (
    <Card className="mb-4">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-2 text-left">
        <span className="font-display text-lg font-bold">🛵 Motorizados</span>
        <span className="text-sm font-bold text-brand-cocoa">
          {rows ? `${rows.length} · ${pending} por aprobar` : "…"} {open ? "▲" : "▼"}
        </span>
      </button>
      {open && (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-brand-ink/60">
            Se registran en «Entrar → Soy nuevo → Motorizado». Apruébalos para que vean y tomen pedidos en{" "}
            <Link href="/motorizado" className="font-bold text-brand-cocoa underline">
              /motorizado
            </Link>
            .
          </p>
          {rows && rows.length === 0 && <Notice>Todavía no hay motorizados registrados.</Notice>}
          {(rows ?? []).map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl bg-brand-sand p-3">
              <div className="min-w-0">
                <p className="truncate font-bold">{r.full_name || "Sin nombre"}</p>
                {r.phone && (
                  <a
                    className="text-sm font-semibold text-brand-cocoa underline"
                    href={`https://wa.me/593${r.phone.replace(/\D/g, "").replace(/^0/, "")}`}
                  >
                    {r.phone}
                  </a>
                )}
              </div>
              {r.rider_approved ? (
                <SecondaryButton onClick={() => setApproved(r, false)} className="h-9 shrink-0 px-3 text-xs">
                  Desactivar
                </SecondaryButton>
              ) : (
                <button
                  type="button"
                  onClick={() => setApproved(r, true)}
                  className="h-9 shrink-0 rounded-full bg-emerald-500 px-4 text-sm font-bold text-white"
                >
                  Aprobar
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
