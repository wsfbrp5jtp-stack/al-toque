/**
 * Sonido y aviso del sistema cuando llega un pedido nuevo a un negocio.
 * Los navegadores solo dejan sonar audio después de que la persona toca
 * algo en la página, por eso el panel tiene el botón "Activar alertas".
 */

import { callFunction, db } from "@/lib/supabase";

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
  registerWorker();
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

/* --------------------- Notificaciones push (página cerrada) --------------------- */

export type PushStatus = "activo" | "bloqueado" | "no-soportado" | "iphone-instalar" | "error";

function registerWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker.register("/sw.js").catch(() => null);
}

function base64ToBytes(b64: string): ArrayBuffer {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const buf = new ArrayBuffer(raw.length);
  const view = new Uint8Array(buf);
  for (let i = 0; i < raw.length; i++) view[i] = raw.charCodeAt(i);
  return buf;
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isInstalled() {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

/**
 * Registra este teléfono/computadora para recibir los pedidos del negocio
 * aunque la página esté cerrada. Llamarlo después de que la persona tocó "Activar".
 */
export async function subscribePush(businessId: string): Promise<PushStatus> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return isIos() && !isInstalled() ? "iphone-instalar" : "no-soportado";
  }
  if (typeof Notification === "undefined") return "no-soportado";
  if (Notification.permission === "default") {
    try {
      await Notification.requestPermission();
    } catch {
      /* sigue abajo */
    }
  }
  if (Notification.permission !== "granted") return "bloqueado";
  try {
    await registerWorker();
    const reg = await navigator.serviceWorker.ready;
    const { publicKey } = await callFunction<{ publicKey: string }>("pedido-push");
    let sub = await reg.pushManager.getSubscription();
    const key = base64ToBytes(publicKey);
    // Si la suscripción vieja es de otra clave, se renueva
    const current = sub?.options?.applicationServerKey;
    if (sub && current && new Uint8Array(current).toString() !== new Uint8Array(key).toString()) {
      await sub.unsubscribe();
      sub = null;
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const j = sub.toJSON();
    await db("push_subscriptions?on_conflict=endpoint", {
      method: "POST",
      body: { business_id: businessId, endpoint: j.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth },
      headersExtra: { Prefer: "resolution=merge-duplicates" },
    });
    return "activo";
  } catch (e) {
    console.error("push", e);
    return "error";
  }
}

/** Deja de recibir notificaciones en este teléfono. */
export async function unsubscribePush() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await db(`push_subscriptions?endpoint=eq.${encodeURIComponent(sub.endpoint)}`, { method: "DELETE" }).catch(() => null);
    await sub.unsubscribe();
  } catch {
    /* nada que hacer */
  }
}

/** Estado actual sin pedir permisos (para mostrarlo al abrir el panel). */
export function pushPermission(): NotificationPermission | "no-soportado" {
  if (typeof Notification === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) return "no-soportado";
  return Notification.permission;
}

export function needsIphoneInstall() {
  return isIos() && !isInstalled();
}
