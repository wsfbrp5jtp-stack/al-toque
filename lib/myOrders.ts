/** Pedidos que hizo este teléfono (para que el cliente vea su estado sin cuenta). */

const KEY = "altoque-mis-pedidos";

export interface MyOrder {
  token: string;
  number: number;
  createdAt: number; // ms
  storeNames: string[];
}

export function getMyOrders(): MyOrder[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as MyOrder[]) : [];
  } catch {
    return [];
  }
}

export function saveMyOrder(o: MyOrder) {
  try {
    const list = [o, ...getMyOrders().filter((x) => x.token !== o.token)].slice(0, 20);
    window.localStorage.setItem(KEY, JSON.stringify(list));
    window.dispatchEvent(new Event("altoque-pedidos"));
  } catch {
    /* sin almacenamiento: igual puede abrir el enlace de WhatsApp */
  }
}

/** El pedido más reciente si es de las últimas 12 horas. */
export function latestActiveOrder(): MyOrder | null {
  const o = getMyOrders()[0];
  if (!o) return null;
  return Date.now() - o.createdAt < 12 * 3600 * 1000 ? o : null;
}

export function trackUrl(token: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://altoque-ec.pages.dev";
  return `${origin}/pedido?t=${token}`;
}
