"use client";

import Link from "next/link";
import { useRestaurant } from "@/lib/data";
import RestaurantView from "@/components/RestaurantView";
import { LoadingScreen } from "@/components/ui";

/** Carga un local (desde la base de datos) y muestra su menú. */
export default function RestaurantScreen({ id }: { id: string }) {
  const { restaurant, loading } = useRestaurant(id);

  if (loading) return <LoadingScreen text="Cargando menú…" />;
  if (!restaurant)
    return (
      <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="font-display text-3xl font-extrabold text-brand-cocoa">Local no encontrado</p>
        <p className="text-brand-ink/70">Puede que este restaurante ya no esté disponible.</p>
        <Link href="/" className="flex h-12 items-center rounded-full bg-brand-cocoa px-6 font-bold text-white">
          Volver al inicio
        </Link>
      </main>
    );
  return <RestaurantView restaurant={restaurant} />;
}
