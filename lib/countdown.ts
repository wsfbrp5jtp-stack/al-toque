"use client";

import { useEffect, useState } from "react";

/** Minutos máximos de un texto como "25-35 min" (→ 35). Si no hay número, usa el valor por defecto. */
export function maxDeliveryMinutes(text: string | undefined | null, fallback = 35): number {
  const nums = (text ?? "").match(/\d+/g)?.map(Number).filter((n) => n > 0) ?? [];
  return nums.length ? Math.max(...nums) : fallback;
}

/** Reloj que se actualiza cada `ms` (por defecto cada segundo). */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

/** 1:05:09 · 23:41 · 0:07 */
export function formatClock(msLeft: number): string {
  const total = Math.max(0, Math.round(Math.abs(msLeft) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
