import { ADS_CONFIG, STORE_CONFIG, type PaymentMethod } from "@/data/menu";
import { money } from "@/lib/utils";
import type { CartItem } from "@/context/CartContext";

export interface OrderData {
  orderNumber: string;
  restaurantName: string;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  customerName: string;
  zoneName: string;
  address: string;
  reference: string;
  paymentType: "efectivo" | "transferencia";
  cashAmount?: number; // con cuánto paga (efectivo)
  bank?: PaymentMethod; // banco elegido (transferencia)
}

const ORDER_COUNTER_KEY = "altoque-order-counter";

/** Genera un número de pedido correlativo en este teléfono: #PED-104 */
export function nextOrderNumber(): string {
  let n = STORE_CONFIG.firstOrderNumber;
  try {
    const saved = Number(window.localStorage.getItem(ORDER_COUNTER_KEY));
    if (saved && saved >= n) n = saved + 1;
    window.localStorage.setItem(ORDER_COUNTER_KEY, String(n));
  } catch {
    // Si el navegador bloquea el almacenamiento, usamos un número aleatorio
    n = n + Math.floor(Math.random() * 900);
  }
  return `#${STORE_CONFIG.orderPrefix}-${n}`;
}

/** Arma el mensaje de texto del pedido con formato de WhatsApp. */
export function buildOrderMessage(o: OrderData): string {
  const lines: string[] = [];
  lines.push(`🛵 *NUEVO PEDIDO ${o.orderNumber}*`);
  lines.push(`🏪 *Local:* ${o.restaurantName}`);
  lines.push("");
  lines.push("*Detalle:*");
  o.items.forEach((it) => {
    lines.push(`• ${it.quantity} x ${it.name} — ${money(it.price * it.quantity)}`);
  });
  lines.push("");
  lines.push(`Subtotal: ${money(o.subtotal)}`);
  lines.push(`Envío (${o.zoneName}): ${money(o.deliveryFee)}`);
  lines.push(`*TOTAL: ${money(o.total)}*`);
  lines.push("");
  lines.push(`👤 *Cliente:* ${o.customerName}`);
  lines.push(`📍 *Barrio:* ${o.zoneName}`);
  lines.push(`🏠 *Dirección:* ${o.address}`);
  if (o.reference) lines.push(`🔎 *Referencia:* ${o.reference}`);
  lines.push("");

  if (o.paymentType === "efectivo") {
    lines.push("💵 *Pago:* Efectivo");
    if (o.cashAmount && o.cashAmount > 0) {
      const change = o.cashAmount - o.total;
      lines.push(`Paga con: ${money(o.cashAmount)}`);
      lines.push(`Cambio a llevar: ${money(Math.max(change, 0))}`);
    } else {
      lines.push("Paga con el monto exacto.");
    }
  } else if (o.bank) {
    lines.push(`🏦 *Pago:* Transferencia — ${o.bank.name} (${o.bank.bank})`);
    lines.push("📎 Envío el comprobante por este chat.");
  }

  lines.push("");
  lines.push(ADS_CONFIG.whatsappFooter);
  return lines.join("\n");
}

/** Devuelve el enlace wa.me listo para abrir. */
export function whatsappUrl(message: string, phone: string = STORE_CONFIG.whatsapp): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
