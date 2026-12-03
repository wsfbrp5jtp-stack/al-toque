"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/context/AuthContext";
import { db, friendlyError } from "@/lib/supabase";
import Toast from "@/components/Toast";
import { ThemePicker } from "@/components/ThemeToggle";
import { Card, Field, LoadingScreen, PageTop, PrimaryButton, SecondaryButton, TextInput } from "@/components/ui";

const ROLE_LABEL = { cliente: "Cliente", negocio: "Negocio", admin: "Administrador", motorizado: "Motorizado" } as const;

export default function AccountScreen() {
  const auth = useAuth();
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [monthOrders, setMonthOrders] = useState<number | null>(null);

  useEffect(() => {
    if (auth.ready && !auth.session) router.replace("/entrar");
  }, [auth.ready, auth.session, router]);

  useEffect(() => {
    if (auth.profile) {
      setFullName(auth.profile.full_name);
      setPhone(auth.profile.phone);
    }
  }, [auth.profile]);

  // Pedidos del cliente en el mes actual (los que suman al ranking)
  useEffect(() => {
    if (!auth.session || auth.profile?.role !== "cliente") return;
    const start = new Date();
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
    db<{ id: number }[]>(
      `orders?select=id&customer_id=eq.${auth.session.user.id}&created_at=gte.${encodeURIComponent(start.toISOString())}`
    )
      .then((r) => setMonthOrders(r.length))
      .catch(() => setMonthOrders(null));
  }, [auth.session, auth.profile?.role]);

  if (!auth.ready || !auth.session) return <LoadingScreen />;
  const role = auth.profile?.role ?? "cliente";

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!auth.session) return;
    setSaving(true);
    try {
      await db(`profiles?id=eq.${auth.session.user.id}`, {
        method: "PATCH",
        body: { full_name: fullName.trim(), phone: phone.trim() },
      });
      await auth.refreshProfile();
      setToast("Datos guardados");
    } catch (err) {
      setToast(friendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    await auth.signOut();
    router.replace("/");
  }

  const initial = (auth.profile?.full_name || auth.session.user.email || "?").trim().charAt(0).toUpperCase();

  return (
    <main className="page-enter space-y-4 px-4 pb-10 pt-4">
      <PageTop title="Mi cuenta" />

      <Card className="flex items-center gap-3">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-cocoa font-display text-2xl font-extrabold text-white">
          {initial}
        </span>
        <div className="min-w-0">
          <p className="truncate font-display text-lg font-bold">{auth.profile?.full_name || "Sin nombre"}</p>
          <p className="truncate text-sm text-brand-ink/60">{auth.session.user.email}</p>
          <span className="mt-1 inline-block rounded-full bg-brand-sand px-2 py-0.5 text-[11px] font-bold text-brand-cocoa">
            {ROLE_LABEL[role]}
          </span>
        </div>
      </Card>

      {role === "cliente" && (
        <Link href="/ranking" className="flex items-center justify-between rounded-2xl bg-brand-ink p-4 text-white shadow-card">
          <span>
            <span className="block text-sm text-white/70">Tus pedidos este mes</span>
            <span className="font-display text-3xl font-extrabold">{monthOrders ?? "—"}</span>
          </span>
          <span className="rounded-full bg-[#F5B301] px-3 py-1.5 text-sm font-bold text-brand-ink">Ver ranking</span>
        </Link>
      )}

      {role === "negocio" && (
        <Link
          href="/negocio"
          className="flex h-14 items-center justify-center rounded-2xl bg-brand-cocoa text-lg font-bold text-white shadow-float"
        >
          Abrir el panel de mi negocio
        </Link>
      )}

      {(role === "motorizado" || role === "admin") && (
        <Link
          href="/motorizado"
          className="flex h-14 items-center justify-center rounded-2xl bg-brand-cocoa text-lg font-bold text-white shadow-float"
        >
          🛵 Panel de motorizado
        </Link>
      )}

      {role === "admin" && (
        <Link
          href="/admin"
          className="flex h-14 items-center justify-center rounded-2xl bg-brand-ink text-lg font-bold text-white shadow-card"
        >
          Panel de administración
        </Link>
      )}

      <Card>
        <h2 className="mb-3 font-display text-lg font-bold">Apariencia</h2>
        <ThemePicker />
      </Card>

      <Card>
        <h2 className="mb-3 font-display text-lg font-bold">Mis datos</h2>
        <form onSubmit={save} className="space-y-4">
          <Field label="Nombre y apellido" hint={role === "cliente" ? "En el ranking se muestra solo tu nombre y la inicial del apellido." : undefined}>
            <TextInput value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
          </Field>
          <Field label="Celular (WhatsApp)">
            <TextInput value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" />
          </Field>
          <PrimaryButton type="submit" loading={saving}>
            Guardar
          </PrimaryButton>
        </form>
      </Card>

      <SecondaryButton type="button" onClick={logout} className="w-full">
        Cerrar sesión
      </SecondaryButton>

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}
