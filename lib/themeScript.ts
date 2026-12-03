/**
 * Modo noche / modo claro: valores compartidos y el script que se ejecuta
 * en <head> antes de pintar (sin React, para poder usarlo en el layout).
 */

/** Apariencia de la web: claro, oscuro o según el teléfono. */
export type ThemePref = "claro" | "oscuro" | "auto";

export const THEME_KEY = "altoque-tema";
export const THEME_EVENT = "altoque-tema";
/** Si la persona nunca eligió, la web se ve en modo oscuro. */
export const DEFAULT_THEME: ThemePref = "oscuro";

/** Aplica el tema guardado antes de pintar la página, para que no parpadee. */
export const THEME_SCRIPT = `(function(){try{var p=localStorage.getItem("${THEME_KEY}")||"${DEFAULT_THEME}";var d=p==="oscuro"||(p==="auto"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light";}catch(e){document.documentElement.dataset.theme="dark";}})();`;
