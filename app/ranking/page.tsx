import type { Metadata } from "next";
import Link from "next/link";
import RankingSection from "@/components/RankingSection";
import { STORE_CONFIG } from "@/data/menu";

export const metadata: Metadata = {
  title: `Ranking del mes · ${STORE_CONFIG.name}`,
};

/** Pantalla propia del ranking mensual (se abre desde la copa del encabezado). */
export default function RankingPage() {
  return (
    <main className="page-enter px-4 pb-6 pt-4">
      <Link
        href="/"
        className="mb-4 inline-flex h-11 items-center gap-2 rounded-full bg-white pl-2 pr-4 font-semibold text-brand-cocoa shadow-card active:scale-95"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Volver al inicio
      </Link>
      <RankingSection />
    </main>
  );
}
