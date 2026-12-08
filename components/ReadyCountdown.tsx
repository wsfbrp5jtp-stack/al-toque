"use client";

import { formatClock, useNow } from "@/lib/countdown";

/** Cuenta regresiva hasta que el plato esté listo. */
export default function ReadyCountdown({ readyBy, minutes, compact = false }: { readyBy: string; minutes: number; compact?: boolean }) {
  const now = useNow(1000);
  const left = new Date(readyBy).getTime() - now;
  const late = left <= 0;
  const urgent = !late && left < 3 * 60_000;
  return (
    <div
      role="timer"
      className={`${compact ? "" : "mb-2 "}flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-bold ${
        late ? "bg-red-100 text-red-800" : urgent ? "bg-amber-100 text-amber-900" : "bg-emerald-50 text-emerald-800"
      }`}
    >
      <span>{late ? "⚠️ Se pasó del tiempo" : `🍳 Listo en (${minutes} min)`}</span>
      <span className="font-display text-lg tabular-nums">{late ? `+${formatClock(left)}` : formatClock(left)}</span>
    </div>
  );
}
