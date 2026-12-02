// Al Toque · Función "pedido-push" (Supabase Edge Function)
// GET  → devuelve la clave pública para que el panel del negocio active las notificaciones.
// POST { order_number } → envía la notificación (suena y vibra) a cada negocio del pedido.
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const keys = await vapidKeys();
    if (req.method === "GET") return json({ publicKey: keys.publicKey });

    const body = await req.json().catch(() => ({}));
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
      for (const s of subs ?? []) {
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
            await db.from("push_subscriptions").delete().eq("id", s.id);
            removed++;
          } else {
            console.error("push error", code, String(e));
          }
        }
      }
    }
    return json({ stores: rows?.length ?? 0, sent, removed });
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
