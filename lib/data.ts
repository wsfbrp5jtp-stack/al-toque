"use client";

import { useCallback, useEffect, useState } from "react";
import { RESTAURANTS, kindInfo, type BusinessKind, type DishExtra, type OpenMode, type Restaurant } from "@/data/menu";
import { db, supabaseEnabled } from "@/lib/supabase";

/* ------------------------- Filas de la base de datos -------------------- */

export interface BusinessRow {
  id: string;
  owner_id: string | null;
  kind: BusinessKind;
  name: string;
  description: string;
  image: string;
  schedule: string;
  open_hour: string;
  close_hour: string;
  open_mode?: OpenMode;
  lat?: number | null;
  lng?: number | null;
  notify_enabled?: boolean;
  delivery_time: string;
  /** true cuando el local ya eligió su tiempo de entrega (solo el admin lo cambia después). */
  delivery_time_locked?: boolean;
  phone: string;
  contact_email: string;
  status: "pendiente" | "aprobado" | "rechazado";
  sort: number;
  created_at: string;
  dishes?: DishRow[];
  promotions?: PromotionRow[];
}

export interface DishRow {
  id: string;
  business_id: string;
  name: string;
  description: string;
  price: number | string;
  category: string;
  image: string;
  available: boolean;
  /** Se muestra con la etiqueta "Agotado" y no se puede pedir. */
  sold_out?: boolean;
  sort: number;
  /** Tallas, tamaños, contenido… según el tipo de negocio. */
  extra?: DishExtra | null;
}

export interface PromotionRow {
  id: string;
  business_id: string;
  title: string;
  description: string;
  active: boolean;
}

/** Convierte un negocio de la base de datos al formato que usa la app. */
export function toRestaurant(b: BusinessRow): Restaurant {
  const dishes = (b.dishes ?? [])
    .filter((d) => d.available)
    .sort((x, y) => x.sort - y.sort || x.name.localeCompare(y.name))
    .map((d) => ({
      id: d.id,
      name: d.name,
      description: d.description,
      price: Number(d.price),
      category: d.category,
      image: d.image,
      extra: d.extra ?? {},
      soldOut: Boolean(d.sold_out),
    }));
  return {
    id: b.id,
    kind: kindInfo(b.kind).id,
    name: b.name,
    description: b.description,
    image: b.image,
    schedule: b.schedule,
    openHour: b.open_hour,
    closeHour: b.close_hour,
    openMode: b.open_mode ?? "auto",
    deliveryTime: b.delivery_time,
    dishes,
    promotions: (b.promotions ?? [])
      .filter((p) => p.active)
      .map((p) => ({ id: p.id, title: p.title, description: p.description })),
  };
}

const SELECT = "select=*,dishes(*),promotions(*)";

/* --------------------------------- Hooks -------------------------------- */

/** Locales aprobados (o los de data/menu.ts si Supabase no está configurado). */
export function useRestaurants() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>(supabaseEnabled ? [] : RESTAURANTS);
  const [loading, setLoading] = useState(supabaseEnabled);

  useEffect(() => {
    if (!supabaseEnabled) return;
    let alive = true;
    db<BusinessRow[]>(`businesses?status=eq.aprobado&${SELECT}&order=sort.asc,created_at.asc`)
      .then((rows) => {
        if (alive) setRestaurants(rows.map(toRestaurant));
      })
      .catch((e) => {
        console.warn("No se pudieron cargar los locales:", e);
        if (alive) setRestaurants(RESTAURANTS);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  return { restaurants, loading };
}

/** Un local por su id. */
export function useRestaurant(id: string) {
  const fallback = RESTAURANTS.find((r) => r.id === id);
  const [restaurant, setRestaurant] = useState<Restaurant | undefined>(supabaseEnabled ? undefined : fallback);
  const [loading, setLoading] = useState(supabaseEnabled);

  useEffect(() => {
    if (!supabaseEnabled) return;
    let alive = true;
    db<BusinessRow[]>(`businesses?id=eq.${encodeURIComponent(id)}&${SELECT}`)
      .then((rows) => {
        if (alive) setRestaurant(rows[0] ? toRestaurant(rows[0]) : undefined);
      })
      .catch((e) => {
        console.warn("No se pudo cargar el local:", e);
        if (alive) setRestaurant(fallback);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return { restaurant, loading };
}

/** Negocio completo (incluye platos no disponibles) para su panel de edición. */
export function useBusiness(id: string | null | undefined) {
  const [business, setBusiness] = useState<BusinessRow | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const rows = await db<BusinessRow[]>(`businesses?id=eq.${encodeURIComponent(id)}&${SELECT}`);
      setBusiness(rows[0] ?? null);
      setError(rows[0] ? null : "No encontramos tu negocio.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { business, loading, error, reload, setBusiness };
}
