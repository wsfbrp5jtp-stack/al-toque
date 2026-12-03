"use client";

import { useTheme, type ThemePref } from "@/lib/theme";

/** Botón redondo del encabezado: cambia entre modo noche y modo claro. */
export function ThemeButton() {
  const { mode, setPref } = useTheme();
  const dark = mode === "dark";
  return (
    <button
      type="button"
      onClick={() => setPref(dark ? "claro" : "oscuro")}
      aria-label={dark ? "Cambiar a modo claro" : "Cambiar a modo noche"}
      title={dark ? "Modo claro" : "Modo noche"}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-brand-cocoa shadow-card active:scale-95"
    >
      {dark ? (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="2" />
          <path
            d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" fill="currentColor" />
        </svg>
      )}
    </button>
  );
}

const OPTIONS: [ThemePref, string, string][] = [
  ["claro", "☀️", "Claro"],
  ["oscuro", "🌙", "Noche"],
  ["auto", "📱", "Como mi teléfono"],
];

/** Selector completo (Mi cuenta): claro, noche o automático. */
export function ThemePicker() {
  const { pref, setPref } = useTheme();
  return (
    <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Apariencia">
      {OPTIONS.map(([value, icon, label]) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={pref === value}
          onClick={() => setPref(value)}
          className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-bold transition active:scale-95 ${
            pref === value ? "bg-brand-cocoa text-white shadow-float" : "bg-brand-sand text-brand-ink/70"
          }`}
        >
          <span className="text-lg" aria-hidden="true">
            {icon}
          </span>
          {label}
        </button>
      ))}
    </div>
  );
}
