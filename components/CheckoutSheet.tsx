"use client";

import { useCallback, useEffect, useState } from "react";
import { ADS_CONFIG, DELIVERY_ZONES, FEE_FAR, FEE_NEAR, FEE_OUT, STORE_CONFIG, feeForLocation } from "@/data/menu";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { callFunction, db, rpc, supabaseEnabled } from "@/lib/supabase";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getCurrentPosition, mapsLink, type LatLng } from "@/lib/geo";
import { saveMyOrder, trackUrl } from "@/lib/myOrders";
import { money } from "@/lib/utils";
import { copyText } from "@/lib/clipboard";
import { buildOrderMessage, nextOrderNumber, whatsappUrl } from "@/lib/whatsapp";
import AdCard from "@/components/AdCard";
import QtyControl from "@/components/QtyControl";
import SmartImage from "@/components/SmartImage";
import Toast from "@/components/Toast";

type PaymentType = "efectivo" | "transferencia";
type Errors = Partial<Record<"name" | "zone" | "address" | "cash" | "bank", string>>;

/** Carrito + formulario de checkout en una hoja que sube desde abajo. */
export default function CheckoutSheet() {
  const cart = useCart();
  const auth = useAuth();
  const [name, setName] = useState("");
  const [sending, setSending] = useState(false);
  const [zoneId, setZoneId] = useState("");
  const [address, setAddress] = useState("");
  const [reference, setReference] = useState("");
  const [coords, setCoords] = useState<LatLng | null>(null);
  const [locating, setLocating] = useState(false);
  const router = useRouter();
  const [payment, setPayment] = useState<PaymentType>("efectivo");
  const [cash, setCash] = useState("");
  const [bankId, setBankId] = useState(STORE_CONFIG.paymentMethods[0]?.id ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);

  const zone = DELIVERY_ZONES.find((z) => z.id === zoneId);
  // Con GPS, la tarifa sale de la distancia real al Parque Central; si no, del barrio elegido
  const gps = coords ? feeForLocation(coords) : null;
  const outOfArea = Boolean(gps?.outside);
  const zoneFee = gps ? gps.fee : zone?.fee ?? 0;
  // Envío según el barrio + recargo por cada tienda adicional (parada extra)
  const extraStops = Math.max(cart.stores.length - 1, 0);
  const extraStopsFee = extraStops * STORE_CONFIG.extraStopFee;
  const deliveryFee = zoneFee + extraStopsFee;
  const total = cart.subtotal + deliveryFee;
  const bank = STORE_CONFIG.paymentMethods.find((b) => b.id === bankId);
  const cashNumber = Number(cash.replace(",", "."));
  const change = cash && !Number.isNaN(cashNumber) ? cashNumber - total : null;

  // Si el cliente inició sesión, su nombre se llena solo
  useEffect(() => {
    if (auth.profile?.full_name && !name) setName(auth.profile.full_name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.profile?.full_name]);

  // Bloquea el scroll de fondo mientras la hoja está abierta
  useEffect(() => {
    if (!cart.isCheckoutOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [cart.isCheckoutOpen]);

  if (!cart.isCheckoutOpen) return <Toast message={toast} onDone={clearToast} />;

  function validate(): Errors {
    const e: Errors = {};
    if (name.trim().length < 2) e.name = "Escribe tu nombre.";
    if (!zone) e.zone = "Elige tu barrio.";
    if (address.trim().length < 5) e.address = "Escribe la dirección exacta.";
    if (payment === "efectivo" && cash) {
      if (Number.isNaN(cashNumber) || cashNumber <= 0) e.cash = "Escribe un monto válido.";
      else if (cashNumber < total) e.cash = `El monto debe ser de al menos ${money(total)}.`;
    }
    if (payment === "transferencia" && !bank) e.bank = "Elige un banco.";
    return e;
  }

  async function sendOrder() {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) {
      setToast("Revisa los campos marcados");
      return;
    }
    if (sending) return;
    setSending(true);
    // Se abre la pestaña de inmediato (si no, el celular la bloquea) y luego se completa
    const win = window.open("", "_blank");
    let orderNumber = "";
    let token = "";
    // Revisa que ninguna tienda del pedido se haya puesto "Cerrado" mientras el cliente elegía
    if (supabaseEnabled) {
      try {
        const ids = cart.stores.map((s) => encodeURIComponent(`"${s.storeId}"`)).join(",");
        const rows = await db<{ id: string; name: string; open_mode: string }[]>(
          `businesses?id=in.(${ids})&select=id,name,open_mode`,
        );
        const closed = rows.filter((r) => r.open_mode === "cerrado");
        if (closed.length > 0) {
          win?.close();
          setSending(false);
          setToast(
            `${closed.map((r) => r.name).join(" y ")} ${closed.length === 1 ? "acaba de cerrar" : "acaban de cerrar"}. Quita sus productos para continuar.`,
          );
          return;
        }
      } catch {
        /* sin conexión: se sigue con el pedido */
      }
    }
    if (supabaseEnabled) {
      try {
        // Se guarda el pedido, una copia para cada tienda y el código para seguirlo
        const r = await rpc<{ number: number; token: string }>("create_order_v3", {
          p_customer_name: name.trim(),
          p_total: total,
          p_stores: cart.stores.map((s) => ({
            store_id: s.storeId,
            subtotal: s.subtotal,
            items: s.items.map((i) => ({ name: i.name, quantity: i.quantity, price: i.price })),
          })),
          p_lat: coords?.lat ?? null,
          p_lng: coords?.lng ?? null,
          p_address: [address.trim(), reference.trim()].filter(Boolean).join(" · "),
          p_zone: zone?.name ?? "",
          // Para el motorizado: cuánto cobrar
          p_payment:
            payment === "efectivo"
              ? cash && cashNumber > total
                ? `Cobrar ${money(total)} en efectivo · paga con ${money(cashNumber)} (llevar ${money(cashNumber - total)} de cambio)`
                : `Cobrar ${money(total)} en efectivo (monto exacto)`
              : `Pagó por transferencia${bank ? ` (${bank.name})` : ""} · no cobrar`,
        });
        const n = r?.number;
        if (typeof n === "number" && n > 0) {
          orderNumber = `#${STORE_CONFIG.orderPrefix}-${n}`;
          token = r.token;
          saveMyOrder({ token, number: n, createdAt: Date.now(), storeNames: cart.stores.map((s) => s.storeName) });
          // Avisa al teléfono de cada negocio (suena y vibra aunque tenga la página cerrada)
          callFunction("pedido-push", { order_number: n }).catch(() => {
            /* si falla, igual le suena en el panel abierto */
          });
        }
      } catch {
        /* sin conexión con la base: se usa el número local */
      }
    }
    const message = buildOrderMessage({
      orderNumber: orderNumber || nextOrderNumber(),
      stores: cart.stores,
      subtotal: cart.subtotal,
      deliveryFee,
      zoneFee,
      extraStops,
      extraStopsFee,
      total,
      customerName: name.trim(),
      zoneName: zone!.name,
      address: address.trim(),
      reference: reference.trim(),
      paymentType: payment,
      cashAmount: payment === "efectivo" && cash ? cashNumber : undefined,
      bank: payment === "transferencia" ? bank : undefined,
      mapsUrl: coords ? mapsLink(coords) : undefined,
      trackUrl: token ? trackUrl(token) : undefined,
    });
    const url = whatsappUrl(message);
    if (win) win.location.href = url;
    else window.location.href = url;
    setSending(false);
    cart.clearCart();
    cart.closeCheckout();
    setToast("¡Pedido enviado por WhatsApp!");
    // El cliente queda viendo el estado de su pedido y el mapa
    if (token) router.push(`/pedido?t=${token}`);
  }

  async function copyAccount() {
    if (!bank) return;
    const ok = await copyText(bank.account);
    setToast(ok ? "Número copiado" : "No se pudo copiar");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label="Tu pedido">
      <button
        type="button"
        aria-label="Cerrar el carrito"
        onClick={cart.closeCheckout}
        className="absolute inset-0 bg-brand-ink/50"
      />
      <div className="relative flex max-h-[92vh] w-full max-w-md flex-col rounded-t-3xl bg-brand-cream">
        {/* Encabezado */}
        <div className="flex items-center justify-between border-b border-brand-sand px-4 py-3">
          <div>
            <p className="font-display text-xl font-extrabold">Tu pedido</p>
            <p className="text-xs text-brand-ink/65">
              {cart.stores.length === 1 ? cart.stores[0].storeName : `${cart.stores.length} tiendas en un solo pedido`}
            </p>
          </div>
          <button
            type="button"
            onClick={cart.closeCheckout}
            aria-label="Cerrar"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand-cocoa shadow-card"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
          {/* Resumen de productos, agrupados por tienda */}
          {cart.stores.map((store) => (
            <section key={store.storeId} aria-label={store.storeName}>
              {cart.stores.length > 1 && (
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <h3 className="font-display text-base font-bold">{store.storeName}</h3>
                  <span className="text-sm font-semibold text-brand-ink/60">{money(store.subtotal)}</span>
                </div>
              )}
              <ul className="space-y-2">
                {store.items.map((item) => (
                  <li key={item.key} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold leading-tight">{item.name}</p>
                      <p className="text-sm text-brand-cocoa">{money(item.price * item.quantity)}</p>
                      <button
                        type="button"
                        onClick={() => cart.removeItem(item.key)}
                        className="mt-1 text-xs font-semibold text-red-700 underline"
                      >
                        Quitar
                      </button>
                    </div>
                    <QtyControl
                      size="sm"
                      label={item.name}
                      quantity={item.quantity}
                      onDecrease={() => cart.setQuantity(item.key, item.quantity - 1)}
                      onIncrease={() => cart.setQuantity(item.key, item.quantity + 1)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <Link
            href="/"
            onClick={cart.closeCheckout}
            className="flex h-12 items-center justify-center rounded-2xl border-2 border-dashed border-brand-kraft text-sm font-bold text-brand-cocoa"
          >
            + Agregar productos de otra tienda
          </Link>

          <AdCard ad={ADS_CONFIG.checkoutPromo} variant="compact" />

          {/* Datos del cliente */}
          <fieldset className="space-y-3">
            <legend className="mb-2 font-display text-lg font-bold">Datos de entrega</legend>

            <Field label="Nombre" error={errors.name}>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                placeholder="Tu nombre y apellido"
                className={inputClass(!!errors.name)}
              />
            </Field>

            <Field label="Barrio" error={errors.zone}>
              <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} className={inputClass(!!errors.zone)}>
                <option value="">Elige tu barrio…</option>
                {[FEE_NEAR, FEE_FAR, FEE_OUT].map((fee) => (
                  <optgroup key={fee} label={fee === FEE_OUT ? `Fuera de la zona · ${money(fee)}` : `Envío ${money(fee)}`}>
                    {DELIVERY_ZONES.filter((z) => z.fee === fee).map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Field>

            <Field label="Dirección exacta" error={errors.address}>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                autoComplete="street-address"
                placeholder="Calle principal, número y calle secundaria"
                className={inputClass(!!errors.address)}
              />
            </Field>

            <div className="rounded-xl bg-brand-sand p-3">
              {coords ? (
                <p className="flex items-center justify-between gap-2 text-sm font-semibold text-emerald-800">
                  <span>{outOfArea ? `📍 Fuera de la zona urbana · carrera ${money(zoneFee)}` : `📍 Ubicación lista · envío ${money(zoneFee)}`}</span>
                  <button type="button" onClick={() => setCoords(null)} className="text-brand-cocoa underline">
                    Quitar
                  </button>
                </p>
              ) : (
                <button
                  type="button"
                  disabled={locating}
                  onClick={async () => {
                    setLocating(true);
                    const p = await getCurrentPosition();
                    setLocating(false);
                    if (p) {
                      setCoords(p);
                      const g = feeForLocation(p);
                      // Sugiere el barrio más cercano si aún no eligió uno
                      if (g.outside) setZoneId(g.nearestZoneId);
                      else if (!zoneId) setZoneId(g.nearestZoneId);
                      if (g.outside) setToast(`Estás fuera de la zona urbana: la carrera cuesta ${money(FEE_OUT)}.`);
                    }
                    else setToast("No pudimos ver tu ubicación. Activa el GPS y da permiso.");
                  }}
                  className="flex w-full items-center justify-center gap-2 text-sm font-bold text-brand-cocoa"
                >
                  {locating ? "Buscando tu ubicación…" : "📍 Compartir mi ubicación (recomendado)"}
                </button>
              )}
              <p className="mt-1 text-center text-xs text-brand-ink/60">Así el motorizado llega directo y ves tu pedido en el mapa.</p>
            </div>

            <Field label="Referencia de la casa (opcional)">
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Ej. casa verde de dos pisos, junto a la tienda"
                className={inputClass(false)}
              />
            </Field>
          </fieldset>

          {/* Método de pago */}
          <fieldset className="space-y-3">
            <legend className="mb-2 font-display text-lg font-bold">Método de pago</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["efectivo", "transferencia"] as PaymentType[]).map((p) => (
                <label
                  key={p}
                  className={`flex h-12 cursor-pointer items-center justify-center rounded-xl border-2 text-sm font-bold ${
                    payment === p ? "border-brand-cocoa bg-brand-cocoa text-white" : "border-brand-sand bg-white text-brand-cocoa"
                  }`}
                >
                  <input
                    type="radio"
                    name="payment"
                    value={p}
                    checked={payment === p}
                    onChange={() => setPayment(p)}
                    className="sr-only"
                  />
                  {p === "efectivo" ? "Efectivo" : "Transferencia"}
                </label>
              ))}
            </div>

            {payment === "efectivo" && (
              <Field label="¿Con cuánto pagas? (opcional)" error={errors.cash}>
                <input
                  value={cash}
                  onChange={(e) => setCash(e.target.value)}
                  inputMode="decimal"
                  placeholder={`Ej. ${Math.ceil(total / 5) * 5 || 10}`}
                  className={inputClass(!!errors.cash)}
                />
                {change !== null && change >= 0 && (
                  <p className="mt-1 text-sm font-semibold text-emerald-800">
                    El repartidor te llevará {money(change)} de cambio.
                  </p>
                )}
              </Field>
            )}

            {payment === "transferencia" && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Banco">
                  {STORE_CONFIG.paymentMethods.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={bankId === m.id}
                      onClick={() => setBankId(m.id)}
                      className={`h-12 rounded-xl border-2 px-1 text-sm font-bold ${
                        bankId === m.id ? "border-brand-cocoa bg-brand-cocoa text-white" : "border-brand-sand bg-white text-brand-cocoa"
                      }`}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
                {errors.bank && <p className="text-sm font-semibold text-red-700">{errors.bank}</p>}

                {bank && (
                  <div className="rounded-2xl bg-white p-4 shadow-card">
                    <SmartImage
                      src={bank.qrImage}
                      alt={`Código QR de ${bank.name}`}
                      placeholderLabel={`QR de ${bank.name}`}
                      className="mx-auto h-48 w-48 rounded-xl"
                    />
                    <dl className="mt-3 space-y-1 text-sm">
                      <div className="flex justify-between gap-2">
                        <dt className="text-brand-ink/60">Banco</dt>
                        <dd className="text-right font-semibold">{bank.bank}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-brand-ink/60">Titular</dt>
                        <dd className="text-right font-semibold">{bank.holder}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-brand-ink/60">{bank.accountLabel}</dt>
                        <dd className="flex items-center gap-2 font-semibold">
                          {bank.account}
                          <button
                            type="button"
                            onClick={copyAccount}
                            className="h-9 rounded-full bg-brand-sand px-3 text-xs font-bold text-brand-cocoa"
                          >
                            Copiar
                          </button>
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-900">
                      Recuerda enviar la foto del comprobante por WhatsApp después de enviar tu pedido.
                    </p>
                  </div>
                )}
              </div>
            )}
          </fieldset>
        </div>

        {/* Totales y envío */}
        <div className="border-t border-brand-sand bg-white px-4 pb-5 pt-3">
          <div className="space-y-1 text-sm">
            <Row label="Subtotal" value={money(cart.subtotal)} />
            <Row label={zone ? `Envío (${zone.name})` : "Envío"} value={zone || gps ? money(zoneFee) : "Elige tu barrio"} />
            {extraStops > 0 && (
              <Row
                label={`${extraStops} ${extraStops === 1 ? "parada adicional" : "paradas adicionales"} (${money(STORE_CONFIG.extraStopFee)} c/u)`}
                value={money(extraStopsFee)}
              />
            )}
            <Row label="Total" value={money(total)} strong />
          </div>
          {supabaseEnabled && auth.ready && !auth.session && (
            <p className="mt-2 text-center text-xs text-brand-ink/65">
              <Link href="/entrar" onClick={cart.closeCheckout} className="font-bold text-brand-cocoa underline">
                Inicia sesión
              </Link>{" "}
              para sumar este pedido al ranking del mes y ganar premios.
            </p>
          )}
          <button
            type="button"
            onClick={sendOrder}
            disabled={sending}
            className="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#1FA855] font-bold text-white shadow-float active:scale-[0.99] disabled:opacity-70"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.2.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.7 11.7 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z" />
            </svg>
            Enviar pedido por WhatsApp
          </button>
        </div>
      </div>
      <Toast message={toast} onDone={clearToast} />
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-brand-ink">{label}</span>
      {children}
      {error && <span className="mt-1 block text-sm font-semibold text-red-700">{error}</span>}
    </label>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? "pt-1 font-display text-lg font-extrabold text-brand-ink" : "text-brand-ink/75"}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function inputClass(hasError: boolean) {
  return `h-12 w-full rounded-xl border-2 bg-white px-3 text-base outline-none focus:ring-2 focus:ring-brand-kraft/30 ${
    hasError ? "border-red-600" : "border-brand-sand focus:border-brand-kraft"
  }`;
}
