import { useEffect, useState } from "react";

/** Apariencia de la web: claro, oscuro o según el teléfono. */
export type ThemePref = "claro" | "oscuro" | "auto";

const KEY = "altoque-tema";
const EVENT = "altoque-tema";
/** Si la persona nunca eligió, la web se ve en modo oscuro. */
export const DEFAULT_THEME: ThemePref = "oscuro";

/**
 * Script que corre antes de pintar la página (va en <head>), para que no
 * parpadee el color equivocado al cargar.
 */
export const THEME_SCRIPT = `(function(){try{var p=localStorage.getItem("${KEY}")||"${DEFAULT_THEME}";var d=p==="oscuro"||(p==="auto"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light";}catch(e){document.documentElement.dataset.theme="dark";}})();`;

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "claro" || v === "oscuro" || v === "auto") return v;
  } catch {
    /* sin almacenamiento */
  }
  return DEFAULT_THEME;
}

function systemDark() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function resolveTheme(p: ThemePref): "dark" | "light" {
  if (p === "auto") return systemDark() ? "dark" : "light";
  return p === "oscuro" ? "dark" : "light";
}

export function applyTheme(p: ThemePref) {
  document.documentElement.dataset.theme = resolveTheme(p);
}

export function setThemePref(p: ThemePref) {
  try {
    localStorage.setItem(KEY, p);
  } catch {
    /* sin almacenamiento: igual se aplica en esta visita */
  }
  applyTheme(p);
  window.dispatchEvent(new Event(EVENT));
}

/** Preferencia actual + el modo que realmente se ve. Se actualiza en todas las pantallas. */
export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(DEFAULT_THEME);
  const [mode, setMode] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const sync = () => {
      const p = getThemePref();
      applyTheme(p);
      setPref(p);
      setMode(resolveTheme(p));
    };
    sync();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystem = () => {
      if (getThemePref() === "auto") {
        applyTheme("auto");
        sync();
      }
    };
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    mq.addEventListener?.("change", onSystem);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
      mq.removeEventListener?.("change", onSystem);
    };
  }, []);

  return { pref, mode, setPref: setThemePref };
}
