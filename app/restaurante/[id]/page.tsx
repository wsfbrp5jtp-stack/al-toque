import type { Metadata } from "next";
import { STORE_CONFIG } from "@/data/menu";
import { getRestaurant } from "@/lib/utils";
import RestaurantScreen from "@/components/RestaurantScreen";

interface Props {
  params: { id: string };
}

// Los locales ahora vienen de la base de datos: la página se arma al abrirla.
export function generateMetadata({ params }: Props): Metadata {
  const r = getRestaurant(params.id);
  return { title: r ? `${r.name} · ${STORE_CONFIG.name}` : STORE_CONFIG.name };
}

export default function RestaurantPage({ params }: Props) {
  return <RestaurantScreen id={params.id} />;
}
