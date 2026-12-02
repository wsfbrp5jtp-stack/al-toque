import type { Metadata } from "next";
import { RESTAURANTS, STORE_CONFIG } from "@/data/menu";
import { getRestaurant } from "@/lib/utils";
import RestaurantScreen from "@/components/RestaurantScreen";

interface Props {
  params: { id: string };
}

// Enlaces antiguos (/restaurante/<id>). Los locales nuevos se abren en /local?id=<id>.
export const dynamicParams = false;

export function generateStaticParams() {
  return RESTAURANTS.map((r) => ({ id: r.id }));
}

export function generateMetadata({ params }: Props): Metadata {
  const r = getRestaurant(params.id);
  return { title: r ? `${r.name} · ${STORE_CONFIG.name}` : STORE_CONFIG.name };
}

export default function RestaurantPage({ params }: Props) {
  return <RestaurantScreen id={params.id} />;
}
