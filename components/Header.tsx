"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import Logo from "@/components/Logo";
import Toast from "@/components/Toast";
import { STORE_CONFIG } from "@/data/menu";
import { copyText } from "@/lib/clipboard";
import { ThemeButton } from "@/components/ThemeToggle";

/** Encabezado con logo, nombre y botón para compartir la web. */
export default function Header() {
  const [toast, setToast] = useState<string | null>(null);
  const auth = useAuth();
  const initial = (auth.profile?.full_name || auth.session?.user.email || "").trim().charAt(0).toUpperCase();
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
    <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-brand-cream/95 px-4 py-3 backdrop-blur">
      <div className="flex min-w-0 items-center gap-2.5">
        <Logo size={42} />
        <div className="min-w-0 leading-tight">
          <p className="whitespace-nowrap font-display text-xl font-extrabold tracking-tight text-brand-cocoa min-[400px]:text-2xl">
            <span className="text-brand-ink">al</span> toque
          </p>
          <p className="truncate text-xs text-brand-ink/60">{STORE_CONFIG.slogan}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 min-[400px]:gap-2">
      <ThemeButton />
      {/* Copa: lleva al ranking del mes */}
      <Link
        href="/ranking"
        aria-label="Ver el ranking del mes"
        title="Ranking del mes"
        className="relative flex h-11 w-11 items-center justify-center rounded-full bg-[#FFF4CC] shadow-card ring-2 ring-[#F5B301] active:scale-95"
      >
        <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 21h8" stroke="#B07D00" strokeWidth="2" strokeLinecap="round" />
          <path d="M12 15v6" stroke="#B07D00" strokeWidth="2.4" />
          <path d="M6.5 6H3.8a2.6 2.6 0 0 0 2.9 4.3M17.5 6h2.7a2.6 2.6 0 0 1-2.9 4.3" fill="none" stroke="#E0A100" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M6.5 3h11v5.5a5.5 5.5 0 0 1-11 0V3Z" fill="#F5B301" />
          <path d="M9 4.5v3.8a3 3 0 0 0 1.3 2.5" fill="none" stroke="#FFE27A" strokeWidth="1.4" strokeLinecap="round" />
          <path d="m12 5.2.7 1.4 1.5.2-1.1 1.1.3 1.5-1.4-.7-1.4.7.3-1.5-1.1-1.1 1.5-.2Z" fill="#FFFFFF" />
        </svg>
      </Link>
      <button
        type="button"
        onClick={share}
        aria-label="Compartir el enlace de la web"
        className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-white px-3 text-sm font-semibold text-brand-cocoa shadow-card active:scale-95"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="18" cy="5" r="2.5" stroke="currentColor" strokeWidth="2" />
          <circle cx="6" cy="12" r="2.5" stroke="currentColor" strokeWidth="2" />
          <circle cx="18" cy="19" r="2.5" stroke="currentColor" strokeWidth="2" />
          <path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" stroke="currentColor" strokeWidth="2" />
        </svg>
        <span className="hidden min-[420px]:inline">Compartir</span>
      </button>
      {auth.enabled && (
        <Link
          href={auth.session ? "/cuenta" : "/entrar"}
          aria-label={auth.session ? "Mi cuenta" : "Iniciar sesión o crear cuenta"}
          title={auth.session ? "Mi cuenta" : "Entrar"}
          className={`flex h-11 w-11 items-center justify-center rounded-full shadow-card active:scale-95 ${
            auth.session ? "bg-brand-cocoa font-display text-lg font-extrabold text-white" : "bg-white text-brand-cocoa"
          }`}
        >
          {auth.session && initial ? (
            initial
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="2" />
              <path d="M4 21a8 8 0 0 1 16 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          )}
        </Link>
      )}
      </div>
      <Toast message={toast} onDone={clearToast} />
    </header>
  );
}
