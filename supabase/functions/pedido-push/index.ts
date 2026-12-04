// Al Toque · Función "pedido-push" (Supabase Edge Function)
// GET  → devuelve la clave pública para que el panel del negocio active las notificaciones.
// POST { order_number } → envía la notificación (suena y vibra) a cada negocio del pedido.
// POST { test: true, business_id } → notificación de prueba (solo el dueño del negocio o un admin).
// POST { ready: order_number } → avisa al motorizado que el pedido ya está listo para recoger.
// POST { rider_test: true } → notificación de prueba al motorizado que llama.
// POST { status_update: order_number } → avisa al cliente (si activó avisos) que el
//   motorizado va a recoger, va en camino o ya entregó su pedido.
// Con cada pedido nuevo también se avisa a todos los motorizados aprobados.
// Las claves se crean solas la primera vez y se guardan en la tabla privada app_secrets.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function readKeys() {
  const { data, error } = await db.from("app_secrets").select("name, value").in("name", ["vapid_public", "vapid_private"]);
  if (error) throw error;
  return {
    publicKey: data?.find((r) => r.name === "vapid_public")?.value as string | undefined,
    privateKey: data?.find((r) => r.name === "vapid_private")?.value as string | undefined,
  };
}

async function vapidKeys() {
  let keys = await readKeys();
  if (!keys.publicKey || !keys.privateKey) {
    const k = webpush.generateVAPIDKeys();
    await db.from("app_secrets").upsert(
      [
        { name: "vapid_public", value: k.publicKey },
        { name: "vapid_private", value: k.privateKey },
      ],
      { onConflict: "name", ignoreDuplicates: true },
    );
    keys = await readKeys();
  }
  return keys as { publicKey: string; privateKey: string };
}

interface Item {
  name: string;
  quantity: number;
}

interface Sub {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
}

async function sendAll(
  subs: Sub[],
  payload: string,
  keys: { publicKey: string; privateKey: string },
  table = "push_subscriptions",
) {
  let sent = 0;
  let removed = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
        TTL: 900,
        urgency: "high",
        vapidDetails: { subject: "https://altoque-ec.pages.dev", publicKey: keys.publicKey, privateKey: keys.privateKey },
      });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) {
        await db.from(table).delete().eq("id", s.id);
        removed++;
      } else {
        console.error("push error", code, String(e));
      }
    }
  }
  return { sent, removed };
}

/** Usuario que llama (por su sesión), o null. */
async function callerId(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await db.auth.getUser(token);
  return data?.user?.id ?? null;
}

/** ¿Quien llama es dueño del negocio o admin? (para la notificación de prueba) */
async function canManage(req: Request, businessId: string) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data } = await db.auth.getUser(token);
  const uid = data?.user?.id;
  if (!uid) return false;
  const { data: b } = await db.from("businesses").select("owner_id").eq("id", businessId).maybeSingle();
  if (b?.owner_id === uid) return true;
  const { data: p } = await db.from("profiles").select("role").eq("id", uid).maybeSingle();
  return p?.role === "admin";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const keys = await vapidKeys();
    if (req.method === "GET") return json({ publicKey: keys.publicKey });

    const body = await req.json().catch(() => ({}));

    // Notificación de prueba desde el panel del negocio
    if (body?.test) {
      const businessId = String(body.business_id ?? "");
      if (!businessId || !(await canManage(req, businessId))) return json({ error: "Sin permiso" }, 403);
      const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("business_id", businessId);
      const payload = JSON.stringify({
        title: "🔔 Prueba de Al Toque",
        body: "Así te llegarán los pedidos nuevos. ¡Todo listo!",
        url: `/negocio?id=${encodeURIComponent(businessId)}`,
      });
      const r = await sendAll((subs ?? []) as Sub[], payload, keys);
      return json({ devices: subs?.length ?? 0, ...r });
    }

    // Prueba para el motorizado que llama
    if (body?.rider_test) {
      const uid = await callerId(req);
      if (!uid) return json({ error: "Sin permiso" }, 403);
      const { data: subs } = await db.from("rider_push").select("id, endpoint, p256dh, auth").eq("user_id", uid);
      const payload = JSON.stringify({
        title: "🛵 Prueba de Al Toque",
        body: "Así te llegarán los pedidos nuevos para entregar.",
        url: "/motorizado",
      });
      const r = await sendAll((subs ?? []) as Sub[], payload, keys, "rider_push");
      return json({ devices: subs?.length ?? 0, ...r });
    }

    // Avisos al cliente sobre su motorizado (una vez por cada estado)
    if (body?.status_update) {
      const num = Number(body.status_update);
      if (!Number.isInteger(num) || num <= 0) return json({ error: "Pedido inválido" }, 400);
      const { data: o } = await db
        .from("orders")
        .select("delivery_status, track_token, rider_name, cust_notified")
        .eq("number", num)
        .maybeSingle();
      const st = o?.delivery_status as string | undefined;
      if (!o || !o.track_token || !st || !["asignado", "en_camino", "entregado"].includes(st) || o.cust_notified === st)
        return json({ sent: 0 });
      const { data: claimed } = await db
        .from("orders")
        .update({ cust_notified: st })
        .eq("number", num)
        .eq("delivery_status", st)
        .or(`cust_notified.is.null,cust_notified.neq.${st}`)
        .select("number");
      if (!claimed?.length) return json({ sent: 0 });
      const rider = o.rider_name || "Tu motorizado";
      const msg: Record<string, { title: string; body: string }> = {
        asignado: { title: `🛵 ${rider} va a recoger tu pedido`, body: "Toca para verlo en el mapa." },
        en_camino: { title: "🛵 ¡Tu pedido va en camino!", body: `${rider} ya salió. Toca para ver por dónde viene.` },
        entregado: { title: "✅ ¡Pedido entregado!", body: "Gracias por pedir en Al Toque. ¡Buen provecho!" },
      };
      const { data: subs } = await db.from("order_push").select("id, endpoint, p256dh, auth").eq("track_token", o.track_token);
      const payload = JSON.stringify({ ...msg[st], url: `/pedido?t=${o.track_token}` });
      const r = await sendAll((subs ?? []) as Sub[], payload, keys, "order_push");
      return json(r);
    }

    // El local marcó "listo": avisar al motorizado que lo tomó (una sola vez)
    if (body?.ready) {
      const num = Number(body.ready);
      if (!Number.isInteger(num) || num <= 0) return json({ error: "Pedido inválido" }, 400);
      const { data: stores } = await db.from("store_orders").select("status").eq("order_number", num);
      const live = (stores ?? []).filter((s) => s.status !== "rechazado");
      if (!live.length || live.some((s) => s.status !== "listo")) return json({ ready: false });
      const { data: claimed } = await db
        .from("orders")
        .update({ ready_notified_at: new Date().toISOString() })
        .eq("number", num)
        .is("ready_notified_at", null)
        .not("rider_id", "is", null)
        .in("delivery_status", ["asignado", "en_camino"])
        .select("rider_id");
      const riderId = claimed?.[0]?.rider_id;
      if (!riderId) return json({ ready: true, sent: 0 });
      const { data: subs } = await db.from("rider_push").select("id, endpoint, p256dh, auth").eq("user_id", riderId);
      const payload = JSON.stringify({
        title: `📦 #PED-${num} está listo`,
        body: "Ya puedes pasar a recogerlo.",
        url: "/motorizado",
      });
      const r = await sendAll((subs ?? []) as Sub[], payload, keys, "rider_push");
      return json({ ready: true, ...r });
    }

    const n = Number(body?.order_number);
    if (!Number.isInteger(n) || n <= 0) return json({ error: "order_number inválido" }, 400);

    // Toma solo los pedidos recientes que aún no se avisaron (así nadie puede repetir avisos)
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: rows, error } = await db
      .from("store_orders")
      .update({ notified_at: new Date().toISOString() })
      .eq("order_number", n)
      .is("notified_at", null)
      .gte("created_at", since)
      .select("business_id, items, subtotal, order_number");
    if (error) throw error;

    let sent = 0;
    let removed = 0;
    for (const row of rows ?? []) {
      // El negocio puede pausar sus notificaciones desde el panel
      const { data: b } = await db.from("businesses").select("notify_enabled").eq("id", row.business_id).maybeSingle();
      if (b && b.notify_enabled === false) continue;
      const { data: subs } = await db
        .from("push_subscriptions")
        .select("id, endpoint, p256dh, auth")
        .eq("business_id", row.business_id);
      const items = (row.items as Item[]) ?? [];
      const payload = JSON.stringify({
        title: `🛍️ ¡Pedido nuevo! #PED-${row.order_number}`,
        body: `${items.map((i) => `${i.quantity}× ${i.name}`).join(", ")} · $${Number(row.subtotal).toFixed(2)}`,
        url: `/negocio?id=${encodeURIComponent(row.business_id)}`,
      });
      const r = await sendAll((subs ?? []) as Sub[], payload, keys);
      sent += r.sent;
      removed += r.removed;
    }
    // Avisar a todos los motorizados aprobados (una sola vez por pedido)
    let riders = 0;
    const { data: fresh } = await db
      .from("orders")
      .update({ riders_notified_at: new Date().toISOString() })
      .eq("number", n)
      .is("riders_notified_at", null)
      .gte("created_at", since)
      .select("number, total, zone");
    if (fresh?.length) {
      const { data: people } = await db
        .from("profiles")
        .select("id, role, rider_approved")
        .or("role.eq.admin,and(role.eq.motorizado,rider_approved.eq.true)");
      const ids = (people ?? []).map((p) => p.id);
      if (ids.length) {
        const { data: subs } = await db.from("rider_push").select("id, endpoint, p256dh, auth").in("user_id", ids);
        const o = fresh[0];
        const payload = JSON.stringify({
          title: `🛵 ¡Pedido para entregar! #PED-${o.number}`,
          body: `${o.zone ? `${o.zone} · ` : ""}$${Number(o.total).toFixed(2)} · Tócalo para tomarlo`,
          url: "/motorizado",
        });
        const r = await sendAll((subs ?? []) as Sub[], payload, keys, "rider_push");
        riders = r.sent;
        removed += r.removed;
      }
    }
    return json({ stores: rows?.length ?? 0, sent, removed, riders });
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
