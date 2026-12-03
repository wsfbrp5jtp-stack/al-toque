/**
 * Conexión con Supabase (usuarios, base de datos e imágenes) usando fetch,
 * sin librerías extra. Las claves se configuran en Netlify:
 *   NEXT_PUBLIC_SUPABASE_URL       → https://xxxx.supabase.co
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY  → clave pública "anon"
 * Si faltan, la app sigue funcionando con los datos de data/menu.ts.
 */

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const supabaseEnabled = Boolean(SUPABASE_URL && SUPABASE_KEY);

export interface AuthUser {
  id: string;
  email: string;
}

export interface Session {
  access_token: string;
  refresh_token: string;
  expires_at: number; // segundos (epoch)
  user: AuthUser;
}

const SESSION_KEY = "altoque-session";

/* ----------------------------- Sesión local ----------------------------- */

export function loadSession(): Session | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function saveSession(s: Session | null) {
  try {
    if (s) window.localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
    /* el navegador bloquea el almacenamiento: la sesión dura hasta recargar */
  }
}

function toSession(data: Record<string, unknown>): Session | null {
  const token = data.access_token as string | undefined;
  const user = data.user as { id: string; email?: string } | undefined;
  if (!token || !user) return null;
  const expiresIn = Number(data.expires_in ?? 3600);
  return {
    access_token: token,
    refresh_token: String(data.refresh_token ?? ""),
    expires_at: Number(data.expires_at ?? Math.floor(Date.now() / 1000) + expiresIn),
    user: { id: user.id, email: user.email ?? "" },
  };
}

/* ------------------------------- Errores -------------------------------- */

/** Traduce los mensajes de Supabase a frases claras en español. */
export function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const m = msg.toLowerCase();
  if (m.includes("invalid login")) return "Correo o contraseña incorrectos.";
  if (m.includes("already registered") || m.includes("already been registered")) return "Ese correo ya tiene una cuenta. Inicia sesión.";
  if (m.includes("password should be")) return "La contraseña debe tener al menos 6 caracteres.";
  if (m.includes("email not confirmed")) return "Confirma tu correo: te enviamos un enlace.";
  if (m.includes("unable to validate email") || m.includes("invalid email")) return "Escribe un correo válido.";
  if (m.includes("rate limit") || m.includes("too many")) return "Demasiados intentos. Espera unos minutos.";
  if (m.includes("failed to fetch") || m.includes("network")) return "Sin conexión. Revisa tu internet.";
  if (m.includes("row-level security") || m.includes("permission")) return "No tienes permiso para hacer esto.";
  return msg || "Algo salió mal. Intenta de nuevo.";
}

async function readError(res: Response): Promise<Error> {
  try {
    const j = await res.json();
    return new Error(j.msg || j.message || j.error_description || j.error || `Error ${res.status}`);
  } catch {
    return new Error(`Error ${res.status}`);
  }
}

/* -------------------------------- Auth ---------------------------------- */

async function authRequest(path: string, body: unknown, token?: string) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_KEY,
      "Content-Type": "application/json",
      Authorization: `Bearer ${token ?? SUPABASE_KEY}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await readError(res);
  return (await res.json()) as Record<string, unknown>;
}

export interface SignUpMeta {
  role: "cliente" | "negocio" | "motorizado";
  full_name: string;
  phone: string;
  business_name?: string;
  business_kind?: string;
}

/** Crea la cuenta. Si el proyecto pide confirmar el correo, devuelve session = null. */
export async function signUp(email: string, password: string, meta: SignUpMeta) {
  const data = await authRequest("signup", { email, password, data: meta });
  const session = toSession(data);
  saveSession(session);
  return { session };
}

export async function signIn(email: string, password: string): Promise<Session> {
  const data = await authRequest("token?grant_type=password", { email, password });
  const session = toSession(data);
  if (!session) throw new Error("No se pudo iniciar sesión.");
  saveSession(session);
  return session;
}

export async function signOut() {
  const s = loadSession();
  saveSession(null);
  if (s) {
    try {
      await authRequest("logout", {}, s.access_token);
    } catch {
      /* da igual si falla: la sesión local ya se borró */
    }
  }
}

let refreshing: Promise<Session | null> | null = null;

/** Devuelve la sesión vigente, renovándola si está por vencer. */
export async function getSession(): Promise<Session | null> {
  if (!supabaseEnabled) return null;
  const s = loadSession();
  if (!s) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s;
  if (!refreshing) {
    refreshing = authRequest("token?grant_type=refresh_token", { refresh_token: s.refresh_token })
      .then((d) => {
        const ns = toSession(d);
        saveSession(ns);
        return ns;
      })
      .catch(() => {
        saveSession(null);
        return null;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

/* ----------------------------- Base de datos ---------------------------- */

interface DbOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  /** Devuelve las filas afectadas (para POST/PATCH). */
  returnRows?: boolean;
  /** Cabeceras extra (por ejemplo Prefer: resolution=merge-duplicates). */
  headersExtra?: Record<string, string>;
}

/** Consulta la API REST de Supabase. path: "dishes?business_id=eq.abc&select=*" */
export async function db<T = unknown>(path: string, opts: DbOptions = {}): Promise<T> {
  const session = await getSession();
  const headers: Record<string, string> = {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${session?.access_token ?? SUPABASE_KEY}`,
  };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.returnRows) headers.Prefer = "return=representation";
  if (opts.headersExtra) Object.assign(headers, opts.headersExtra);
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  if (!res.ok) throw await readError(res);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

/** Llama a una función de la base de datos (create_order, monthly_ranking…). */
export function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}) {
  return db<T>(`rpc/${fn}`, { method: "POST", body: args });
}

/** Llama a una función del servidor de Supabase (por ejemplo "pedido-push"). */
export async function callFunction<T = unknown>(name: string, body?: unknown): Promise<T> {
  const session = await getSession();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${session?.access_token ?? SUPABASE_KEY}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    keepalive: true,
  });
  if (!res.ok) throw await readError(res);
  return (await res.json()) as T;
}

/* ------------------------------- Imágenes ------------------------------- */

/** Sube una imagen a la carpeta del negocio y devuelve su dirección pública. */
export async function uploadImage(businessId: string, file: File): Promise<string> {
  const session = await getSession();
  if (!session) throw new Error("Inicia sesión para subir imágenes.");
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${businessId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/imagenes/${path}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": file.type || "image/jpeg",
      "x-upsert": "true",
    },
    body: file,
  });
  if (!res.ok) throw await readError(res);
  return `${SUPABASE_URL}/storage/v1/object/public/imagenes/${path}`;
}
