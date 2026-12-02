"use client";

import { useEffect, useState } from "react";
import { RANKING_CONFIG, type RankingCustomer } from "@/data/menu";
import { rpc, supabaseEnabled } from "@/lib/supabase";

/** Colores de los 3 primeros puestos (oro, plata, bronce). */
const MEDALS = [
  "bg-[#F5B301] text-brand-ink",
  "bg-[#C9CED6] text-brand-ink",
  "bg-[#D08A4E] text-white",
];

/** Ranking mensual de clientes: los 5 primeros lugares y sus premios. */
export default function RankingSection() {
  // Con base de datos, el ranking se calcula solo con los pedidos del mes
  const [customers, setCustomers] = useState<RankingCustomer[]>(RANKING_CONFIG.customers);

  useEffect(() => {
    if (!supabaseEnabled) return;
    rpc<{ name: string; orders: number }[]>("monthly_ranking")
      .then((rows) => setCustomers(rows.map((r) => ({ name: r.name, orders: Number(r.orders) }))))
      .catch(() => {
        /* si falla, se queda la lista de data/menu.ts */
      });
  }, []);

  if (!RANKING_CONFIG.enabled) return null;

  const places = Array.from({ length: 5 }, (_, i) => ({
    position: i + 1,
    customer: customers[i],
    prize: RANKING_CONFIG.prizes[i] ?? "",
  }));

  return (
    <section id="ranking" className="overflow-hidden rounded-2xl bg-white shadow-card">
      {/* Encabezado */}
      <div className="flex items-center gap-3 bg-brand-ink px-4 py-4 text-white">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-cocoa">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M7 4h10v4a5 5 0 0 1-10 0V4Z" fill="#FFFFFF" />
            <path d="M7 6H4.5a2.5 2.5 0 0 0 2.6 3.5M17 6h2.5a2.5 2.5 0 0 1-2.6 3.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M12 13v4M8.5 20h7" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </span>
        <div className="leading-tight">
          <h2 className="font-display text-xl font-extrabold">Ranking del mes</h2>
          <p className="text-sm text-white/70">{RANKING_CONFIG.month}</p>
        </div>
      </div>

      {/* Puestos */}
      <ol className="divide-y divide-brand-sand">
        {places.map(({ position, customer, prize }) => (
          <li key={position} className="flex items-center gap-3 px-4 py-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-base font-extrabold ${
                MEDALS[position - 1] ?? "bg-brand-sand text-brand-cocoa"
              }`}
              aria-label={`Puesto ${position}`}
            >
              {position}
            </span>
            <div className="min-w-0 flex-1">
              <p className={`truncate font-bold ${customer ? "text-brand-ink" : "text-brand-ink/40"}`}>
                {customer ? customer.name : "¿Serás tú?"}
              </p>
              {prize && (
                <p className="flex items-center gap-1 text-sm text-brand-cocoa">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect x="3" y="9" width="18" height="12" rx="2" stroke="currentColor" strokeWidth="2" />
                    <path d="M12 9v12M3 13h18M12 9C10 5 6.5 5 6.5 7.2S10 9 12 9Zm0 0c2-4 5.5-4 5.5-1.8S14 9 12 9Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                  </svg>
                  {prize}
                </p>
              )}
            </div>
            <span className="shrink-0 whitespace-nowrap text-right text-sm font-semibold text-brand-ink/60">
              {customer ? `${customer.orders} ${customer.orders === 1 ? "pedido" : "pedidos"}` : "—"}
            </span>
          </li>
        ))}
      </ol>

      <p className="bg-brand-sand/60 px-4 py-3 text-sm text-brand-ink/70">{RANKING_CONFIG.rule}</p>
    </section>
  );
}
