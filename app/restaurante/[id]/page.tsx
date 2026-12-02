import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { RESTAURANTS, STORE_CONFIG } from "@/data/menu";
import { getRestaurant } from "@/lib/utils";
import RestaurantView from "@/components/RestaurantView";

interface Props {
  params: { id: string };
}

// Genera una página por cada restaurante de data/menu.ts
export function generateStaticParams() {
  return RESTAURANTS.map((r) => ({ id: r.id }));
}

export function generateMetadata({ params }: Props): Metadata {
  const r = getRestaurant(params.id);
  return { title: r ? `${r.name} · ${STORE_CONFIG.name}` : STORE_CONFIG.name };
}

export default function RestaurantPage({ params }: Props) {
  const restaurant = getRestaurant(params.id);
  if (!restaurant) notFound();
  return <RestaurantView restaurant={restaurant} />;
}
