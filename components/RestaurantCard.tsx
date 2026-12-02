import Link from "next/link";
import { kindInfo, type Restaurant } from "@/data/menu";
import KindIcon from "@/components/KindIcon";
import SmartImage from "@/components/SmartImage";
import OpenBadge from "@/components/OpenBadge";

interface Props {
  restaurant: Restaurant;
  /** Productos que coinciden con la búsqueda (opcional). */
  matches?: string[];
}

export default function RestaurantCard({ restaurant, matches = [] }: Props) {
  return (
    <Link
      href={`/local?id=${encodeURIComponent(restaurant.id)}`}
      className="block overflow-hidden rounded-2xl bg-white shadow-card transition active:scale-[0.99]"
    >
      <SmartImage
        src={restaurant.image}
        alt={`Foto de ${restaurant.name}`}
        placeholderLabel={restaurant.name}
        className="h-36 w-full"
      />
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display text-lg font-bold leading-tight text-brand-ink">{restaurant.name}</h3>
          <OpenBadge restaurant={restaurant} />
        </div>
        <p className="mt-0.5 text-sm text-brand-ink/70">{restaurant.description}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-brand-cocoa">
          <span className="flex items-center gap-1">
            <KindIcon kind={kindInfo(restaurant.kind).id} size={14} /> {kindInfo(restaurant.kind).label}
          </span>
          <span className="flex items-center gap-1">
            <ClockIcon /> {restaurant.schedule}
          </span>
          <span className="flex items-center gap-1">
            <BikeIcon /> {restaurant.deliveryTime}
          </span>
        </div>
        {matches.length > 0 && (
          <p className="mt-2 rounded-lg bg-brand-sand px-2 py-1 text-xs text-brand-ink/80">
            Coincide: {matches.slice(0, 3).join(", ")}
            {matches.length > 3 ? "…" : ""}
          </p>
        )}
      </div>
    </Link>
  );
}

function ClockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
      <path d="M12 7v5l3 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function BikeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="5.5" cy="16.5" r="3" stroke="currentColor" strokeWidth="2" />
      <circle cx="18.5" cy="16.5" r="3" stroke="currentColor" strokeWidth="2" />
      <path d="M5.5 16.5L9 11h6l3.5 5.5M15 11l1.5-4H19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
