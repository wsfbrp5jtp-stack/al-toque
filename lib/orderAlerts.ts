/**
 * Sonido y aviso del sistema cuando llega un pedido nuevo a un negocio.
 * Los navegadores solo dejan sonar audio después de que la persona toca
 * algo en la página, por eso el panel tiene el botón "Activar alertas".
 */

const PREF_KEY = "altoque-alertas";

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  return ctx;
}

/** Hay que llamarlo dentro de un toque/clic para que el navegador permita el sonido. */
export async function unlockAlerts(): Promise<boolean> {
  const c = audio();
  if (c && c.state === "suspended") {
    try {
      await c.resume();
    } catch {
      /* sigue intentando en el próximo toque */
    }
  }
  if (typeof Notification !== "undefined" && Notification.permission === "default") {
    try {
      await Notification.requestPermission();
    } catch {
      /* algunos navegadores no lo permiten: igual suena */
    }
  }
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* sin service worker: igual suena */
    });
  }
  setAlertsPref(true);
  return Boolean(c && c.state === "running");
}

export function alertsReady(): boolean {
  return Boolean(ctx && ctx.state === "running");
}

export function getAlertsPref(): boolean {
  try {
    return window.localStorage.getItem(PREF_KEY) === "1";
  } catch {
    return false;
  }
}

export function setAlertsPref(on: boolean) {
  try {
    if (on) window.localStorage.setItem(PREF_KEY, "1");
    else window.localStorage.removeItem(PREF_KEY);
  } catch {
    /* sin almacenamiento: dura hasta recargar */
  }
}

/** "Ding-dong" fuerte de tres notas, como un timbre. */
export function playOrderSound() {
  const c = audio();
  if (!c || c.state !== "running") return;
  const notes = [
    [880, 0],
    [1175, 0.18],
    [1568, 0.36],
  ];
  for (const [freq, at] of notes) {
    const t = c.currentTime + at;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.9, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.55);
  }
  try {
    navigator.vibrate?.([300, 120, 300, 120, 300]);
  } catch {
    /* no todos los teléfonos vibran desde la web */
  }
}

/** Aviso del sistema (aparece aunque la pestaña esté detrás de otra). */
export function showOrderNotification(title: string, body: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const options = { body, icon: "/logo.svg", tag: "altoque-pedido", requireInteraction: true };
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg) return reg.showNotification(title, options);
        new Notification(title, options);
      })
      .catch(() => {
        /* queda el sonido */
      });
    return;
  }
  try {
    const n = new Notification(title, { body, icon: "/logo.svg", tag: "altoque-pedido", requireInteraction: true });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    /* Android Chrome solo permite avisos desde un service worker: queda el sonido */
  }
}
