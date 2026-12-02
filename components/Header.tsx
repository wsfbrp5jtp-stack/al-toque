"use client";

import { useCallback, useState } from "react";
import Logo from "@/components/Logo";
import Toast from "@/components/Toast";
import { STORE_CONFIG } from "@/data/menu";
import { copyText } from "@/lib/clipboard";

/** Encabezado con logo, nombre y botón para compartir la web. */
export default function Header() {
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);

  async function share() {
    const url = window.location.origin;
    if (navigator.share) {
      try {
        await navigator.share({ title: STORE_CONFIG.name, text: STORE_CONFIG.shareText, url });
        return;
      } catch {
        /* el usuario canceló: no hacemos nada */
        return;
      }
    }
    const ok = await copyText(`${STORE_CONFIG.shareText} ${url}`);
    setToast(ok ? "Enlace copiado" : "No se pudo copiar el enlace");
  }

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between bg-brand-cream/95 px-4 py-3 backdrop-blur">
      <div className="flex items-center gap-2.5">
        <Logo size={42} />
        <div className="leading-tight">
          <p className="font-display text-2xl font-extrabold tracking-tight text-brand-cocoa">
            <span className="text-brand-ink">al</span> toque
          </p>
          <p className="text-xs text-brand-ink/60">{STORE_CONFIG.slogan}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={share}
        aria-label="Compartir el enlace de la web"
        className="flex h-11 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-brand-cocoa shadow-card active:scale-95"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="18" cy="5" r="2.5" stroke="currentColor" strokeWidth="2" />
          <circle cx="6" cy="12" r="2.5" stroke="currentColor" strokeWidth="2" />
          <circle cx="18" cy="19" r="2.5" stroke="currentColor" strokeWidth="2" />
          <path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" stroke="currentColor" strokeWidth="2" />
        </svg>
        Compartir
      </button>
      <Toast message={toast} onDone={clearToast} />
    </header>
  );
}
