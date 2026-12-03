"use client";

import { useCallback, useEffect, useState } from "react";
import type { BusinessRow } from "@/lib/data";
import { db, friendlyError } from "@/lib/supabase";
import { TONES, currentEndpoint, playOrderSound, unlockAlerts, type Tone } from "@/lib/orderAlerts";
import { PushNote, type StoreOrdersState } from "@/components/OrdersTab";
import { Card, Notice, SecondaryButton, Select, Spinner } from "@/components/ui";

interface DeviceRow {
  id: number;
  endpoint: string;
  device_label: string;
  created_at: string;
}

/** Interruptor tipo iPhone/Android. */
export function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <label className={`flex items-center justify-between gap-3 py-2 ${disabled ? "opacity-50" : ""}`}>
      <span>
        <span className="block font-semibold text-brand-ink">{label}</span>
        {hint && <span className="block text-sm text-brand-ink/60">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-8 w-14 shrink-0 rounded-full transition ${checked ? "bg-emerald-500" : "bg-zinc-300"}`}
      >
        <span
          className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${checked ? "left-7" : "left-1"}`}
        />
      </button>
    </label>
  );
}

export default function NotificationsTab({
  state,
  business,
  onSaved,
  notify,
}: {
  state: StoreOrdersState;
  business: BusinessRow;
  onSaved: (b: BusinessRow) => void;
  notify: (m: string) => void;
}) {
  const { settings, updateSettings, push } = state;
  const notifyEnabled = business.notify_enabled !== false;
  const [savingNotify, setSavingNotify] = useState(false);
  const [testing, setTesting] = useState(false);
  const [devices, setDevices] = useState<DeviceRow[] | null>(null);
  const [mine, setMine] = useState<string | null>(null);

  const loadDevices = useCallback(async () => {
    try {
      const rows = await db<DeviceRow[]>(
        `push_subscriptions?business_id=eq.${encodeURIComponent(business.id)}&select=id,endpoint,device_label,created_at&order=created_at.desc`,
      );
      setDevices(rows);
    } catch {
      setDevices([]);
    }
    setMine(await currentEndpoint());
  }, [business.id]);

  useEffect(() => {
    loadDevices();
  }, [loadDevices, push]);

  async function toggleNotify(v: boolean) {
    setSavingNotify(true);
    try {
      const rows = await db<BusinessRow[]>(`businesses?id=eq.${encodeURIComponent(business.id)}`, {
        method: "PATCH",
        body: { notify_enabled: v },
        returnRows: true,
      });
      if (rows[0]) onSaved({ ...business, ...rows[0] });
      notify(v ? "Notificaciones de pedidos activadas" : "Notificaciones pausadas en todos los teléfonos");
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setSavingNotify(false);
    }
  }

  async function test() {
    setTesting(true);
    try {
      const r = await state.sendTest();
      if (r.devices === 0) notify("Primero activa las notificaciones en este teléfono.");
      else if (r.sent === 0) notify("No se pudo entregar. Toca «Activar en este teléfono» otra vez.");
      else notify(`Prueba enviada a ${r.sent} ${r.sent === 1 ? "teléfono" : "teléfonos"}. Debería sonar en unos segundos.`);
    } catch (e) {
      notify(friendlyError(e));
    } finally {
      setTesting(false);
      loadDevices();
    }
  }

  async function removeDevice(d: DeviceRow) {
    try {
      await db(`push_subscriptions?id=eq.${d.id}`, { method: "DELETE" });
      if (d.endpoint === mine) state.disableAlerts();
      setDevices((list) => (list ?? []).filter((x) => x.id !== d.id));
      notify("Teléfono quitado");
    } catch (e) {
      notify(friendlyError(e));
    }
  }

  async function tryTone(tone: Tone) {
    await unlockAlerts();
    playOrderSound(tone);
  }

  const thisDeviceOn = push === "activo" || Boolean(mine && devices?.some((d) => d.endpoint === mine));

  return (
    <div className="space-y-3">
      {/* Interruptor general del negocio */}
      <Card>
        <h2 className="mb-1 font-display text-lg font-bold">Notificaciones de pedidos</h2>
        <Toggle
          checked={notifyEnabled}
          disabled={savingNotify}
          onChange={toggleNotify}
          label={notifyEnabled ? "Activadas" : "Pausadas"}
          hint="Cuando un cliente te pida algo, te llega un aviso a la pantalla que suena y vibra, aunque tengas la página cerrada."
        />
        {!notifyEnabled && (
          <Notice tone="warn">Están pausadas: ningún teléfono recibirá avisos. Los pedidos igual aparecen en la pestaña Pedidos.</Notice>
        )}
      </Card>

      {/* Este teléfono */}
      <Card className="space-y-2">
        <h2 className="font-display text-lg font-bold">Este teléfono</h2>
        <p className="text-sm text-brand-ink/70">
          {thisDeviceOn
            ? "✅ Este teléfono recibe los pedidos."
            : "Este teléfono todavía no recibe los pedidos. Actívalo y toca «Permitir» cuando el navegador pregunte."}
        </p>
        <PushNote push={push === "activo" ? null : push} />
        <div className="grid grid-cols-2 gap-2">
          {thisDeviceOn ? (
            <SecondaryButton onClick={state.disableAlerts}>Desactivar aquí</SecondaryButton>
          ) : (
            <button
              type="button"
              onClick={() => state.enableAlerts()}
              className="flex h-11 items-center justify-center rounded-full bg-brand-cocoa px-3 text-sm font-bold text-white active:scale-95"
            >
              🔔 Activar aquí
            </button>
          )}
          <SecondaryButton onClick={test} disabled={testing || !notifyEnabled}>
            {testing ? <Spinner /> : "📨"} Enviar prueba
          </SecondaryButton>
        </div>
      </Card>

      {/* Sonido con el panel abierto */}
      <Card>
        <h2 className="mb-1 font-display text-lg font-bold">Sonido con el panel abierto</h2>
        <Toggle
          checked={settings.sound}
          onChange={(v) => updateSettings({ sound: v })}
          label="Sonar cuando llega un pedido"
          hint="Mientras tengas esta página abierta."
        />
        <div className="py-2">
          <span className="mb-1 block font-semibold text-brand-ink">Tono</span>
          <div className="flex gap-2">
            <Select
              value={settings.tone}
              onChange={(e) => updateSettings({ tone: e.target.value as Tone })}
              disabled={!settings.sound}
              aria-label="Tono del aviso"
            >
              {TONES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </Select>
            <SecondaryButton onClick={() => tryTone(settings.tone)} className="shrink-0">
              ▶ Probar
            </SecondaryButton>
          </div>
        </div>
        <Toggle
          checked={settings.repeat}
          disabled={!settings.sound}
          onChange={(v) => updateSettings({ repeat: v })}
          label="Repetir hasta que lo marque «Recibido»"
          hint="Suena cada 4 segundos para que no se te pase ningún pedido."
        />
        <Toggle
          checked={settings.vibrate}
          onChange={(v) => updateSettings({ vibrate: v })}
          label="Vibrar"
          hint="En teléfonos Android."
        />
      </Card>

      {/* Teléfonos registrados */}
      <Card>
        <h2 className="mb-2 font-display text-lg font-bold">Teléfonos que reciben los pedidos</h2>
        {devices === null ? (
          <div className="flex items-center gap-2 text-brand-ink/60">
            <Spinner /> Cargando…
          </div>
        ) : devices.length === 0 ? (
          <p className="text-sm text-brand-ink/60">Ninguno todavía. Activa las notificaciones en cada teléfono del local.</p>
        ) : (
          <ul className="divide-y divide-brand-sand">
            {devices.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-2 py-2">
                <span>
                  <span className="block font-semibold">
                    📱 {d.device_label || "Teléfono"} {d.endpoint === mine && <span className="text-emerald-700">(este)</span>}
                  </span>
                  <span className="block text-xs text-brand-ink/60">
                    Desde {new Date(d.created_at).toLocaleDateString("es-EC", { day: "numeric", month: "short" })}
                  </span>
                </span>
                <button type="button" onClick={() => removeDevice(d)} className="text-sm font-bold text-brand-cocoa underline">
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="space-y-1 text-sm text-brand-ink/75">
        <h2 className="font-display text-base font-bold text-brand-ink">Consejos para no perder pedidos</h2>
        <p>• Ten el volumen de notificaciones alto y el teléfono sin modo silencio.</p>
        <p>• En Android, quita el «ahorro de batería» para Chrome.</p>
        <p>• En iPhone, abre Al Toque desde el ícono que agregaste a tu pantalla de inicio.</p>
        <p>• El sonido del aviso con la página cerrada es el tono de notificaciones de tu teléfono.</p>
      </Card>
    </div>
  );
}
