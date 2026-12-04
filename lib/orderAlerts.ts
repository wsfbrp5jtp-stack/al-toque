/**
 * Sonido y aviso del sistema cuando llega un pedido nuevo a un negocio.
 * Los navegadores solo dejan sonar audio después de que la persona toca
 * algo en la página, por eso el panel tiene el botón "Activar alertas".
 */

import { callFunction, db, rpc } from "@/lib/supabase";

const PREF_KEY = "altoque-alertas";
const SETTINGS_KEY = "altoque-avisos";

export type Tone = "timbre" | "campana" | "alarma";

/** Configuración de avisos de este teléfono / computadora. */
export interface AlertSettings {
  sound: boolean; // suena con la página abierta
  tone: Tone;
  repeat: boolean; // repetir hasta marcar "Recibido"
  vibrate: boolean;
}

export const DEFAULT_SETTINGS: AlertSettings = { sound: true, tone: "timbre", repeat: true, vibrate: true };

export const TONES: { id: Tone; label: string }[] = [
  { id: "timbre", label: "Timbre (ding-dong)" },
  { id: "campana", label: "Campana" },
  { id: "alarma", label: "Alarma fuerte" },
];

export function getSettings(): AlertSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AlertSettings>) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: AlertSettings) {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* sin almacenamiento */
  }
  // El service worker lee la preferencia de vibración desde aquí
  try {
    caches
      ?.open("altoque-prefs")
      .then((c) => c.put("/__altoque_prefs", new Response(JSON.stringify({ vibrate: s.vibrate }))))
      .catch(() => null);
  } catch {
    /* navegador sin caché */
  }
}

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

const TONE_NOTES: Record<Tone, { type: OscillatorType; notes: [number, number, number][] }> = {
  // [frecuencia, inicio (s), duración (s)]
  timbre: { type: "triangle", notes: [[880, 0, 0.5], [1175, 0.18, 0.5], [1568, 0.36, 0.55]] },
  campana: { type: "sine", notes: [[1318, 0, 1.2], [1975, 0, 0.9], [1318, 0.6, 1.2], [1975, 0.6, 0.9]] },
  alarma: {
    type: "square",
    notes: [[988, 0, 0.16], [784, 0.18, 0.16], [988, 0.36, 0.16], [784, 0.54, 0.16], [988, 0.72, 0.16], [784, 0.9, 0.16]],
  },
};

/** Suena el tono elegido (y vibra si está activado). */
export function playOrderSound(tone?: Tone) {
  const settings = getSettings();
  const c = audio();
  if (c && c.state === "running") {
    const { type, notes } = TONE_NOTES[tone ?? settings.tone] ?? TONE_NOTES.timbre;
    const volume = type === "square" ? 0.35 : 0.9;
    for (const [freq, at, dur] of notes) {
      const t = c.currentTime + at;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(c.destination);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }
  }
  if (settings.vibrate) {
    try {
      navigator.vibrate?.([300, 120, 300, 120, 300]);
    } catch {
      /* no todos los teléfonos vibran desde la web */
    }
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
      body: {
        business_id: businessId,
        endpoint: j.endpoint,
        p256dh: j.keys?.p256dh,
        auth: j.keys?.auth,
        device_label: deviceLabel(),
      },
      headersExtra: { Prefer: "resolution=merge-duplicates" },
    });
    return "activo";
  } catch (e) {
    console.error("push", e);
    return "error";
  }
}

/** Nombre corto del aparato: "Android · Chrome", "iPhone · Safari", "Windows · Edge"… */
export function deviceLabel(): string {
  const ua = navigator.userAgent;
  const os = /android/i.test(ua)
    ? "Android"
    : /iphone|ipad|ipod/i.test(ua)
      ? "iPhone"
      : /windows/i.test(ua)
        ? "Windows"
        : /mac os/i.test(ua)
          ? "Mac"
          : /linux/i.test(ua)
            ? "Linux"
            : "Equipo";
  const br = /edg\//i.test(ua)
    ? "Edge"
    : /samsungbrowser/i.test(ua)
      ? "Samsung Internet"
      : /firefox|fxios/i.test(ua)
        ? "Firefox"
        : /chrome|crios/i.test(ua)
          ? "Chrome"
          : /safari/i.test(ua)
            ? "Safari"
            : "Navegador";
  return `${os} · ${br}`;
}

/** Endpoint de este aparato (para marcarlo en la lista de teléfonos). */
export async function currentEndpoint(): Promise<string | null> {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    return sub?.endpoint ?? null;
  } catch {
    return null;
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

/**
 * Motorizados: registra este teléfono para recibir los pedidos nuevos y el
 * aviso de "listo para recoger", aunque la página esté cerrada.
 */
export async function subscribeRiderPush(): Promise<PushStatus> {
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
    const current = sub?.options?.applicationServerKey;
    if (sub && current && new Uint8Array(current).toString() !== new Uint8Array(key).toString()) {
      await sub.unsubscribe();
      sub = null;
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const j = sub.toJSON();
    await db("rider_push?on_conflict=endpoint", {
      method: "POST",
      body: { endpoint: j.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth, device_label: deviceLabel() },
      headersExtra: { Prefer: "resolution=merge-duplicates" },
    });
    return "activo";
  } catch (e) {
    console.error("push motorizado", e);
    return "error";
  }
}

/** ¿Este teléfono ya recibe los avisos de motorizado? */
export async function riderPushActive(): Promise<boolean> {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
    const ep = await currentEndpoint();
    if (!ep) return false;
    const rows = await db<{ id: number }[]>(`rider_push?select=id&endpoint=eq.${encodeURIComponent(ep)}`);
    return rows.length > 0;
  } catch {
    return false;
  }
}

const ORDER_PUSH_KEY = "altoque-avisos-pedido";

/** ¿Este teléfono ya activó los avisos de este pedido? */
export function orderPushSaved(token: string): boolean {
  try {
    const list = JSON.parse(localStorage.getItem(ORDER_PUSH_KEY) || "[]") as string[];
    return list.includes(token) && typeof Notification !== "undefined" && Notification.permission === "granted";
  } catch {
    return false;
  }
}

/**
 * Clientes: avisos de su pedido (el motorizado va a recoger, va en camino,
 * entregado) aunque cierren la página. No necesita cuenta: usa el código del pedido.
 */
export async function subscribeOrderPush(token: string): Promise<PushStatus> {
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
    const current = sub?.options?.applicationServerKey;
    if (sub && current && new Uint8Array(current).toString() !== new Uint8Array(key).toString()) {
      await sub.unsubscribe();
      sub = null;
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const j = sub.toJSON();
    const ok = await rpc<boolean>("order_push_subscribe", {
      p_token: token,
      p_endpoint: j.endpoint,
      p_p256dh: j.keys?.p256dh ?? "",
      p_auth: j.keys?.auth ?? "",
    });
    if (!ok) return "error";
    try {
      const list = JSON.parse(localStorage.getItem(ORDER_PUSH_KEY) || "[]") as string[];
      localStorage.setItem(ORDER_PUSH_KEY, JSON.stringify([token, ...list.filter((t) => t !== token)].slice(0, 20)));
    } catch {
      /* sin almacenamiento */
    }
    return "activo";
  } catch (e) {
    console.error("push pedido", e);
    return "error";
  }
}
