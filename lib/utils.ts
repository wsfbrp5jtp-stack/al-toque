import { RESTAURANTS, type Restaurant } from "@/data/menu";

/** Formatea un número como dinero: 3.5 → "$3.50" */
export function money(value: number): string {
  return `$${value.toFixed(2)}`;
}

/** Busca un restaurante por su id. */
export function getRestaurant(id: string): Restaurant | undefined {
  return RESTAURANTS.find((r) => r.id === id);
}

/** Indica si el local está abierto ahora según su openHour / closeHour. */
export function isOpenNow(r: Restaurant, now: Date = new Date()): boolean {
  const toMin = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + (m || 0);
  };
  const current = now.getHours() * 60 + now.getMinutes();
  const open = toMin(r.openHour);
  const close = toMin(r.closeHour);
  // Soporta horarios que cruzan la medianoche (ej. 18:00 – 02:00)
  return open <= close
    ? current >= open && current < close
    : current >= open || current < close;
}

/** Quita tildes y pasa a minúsculas para búsquedas tolerantes. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}
