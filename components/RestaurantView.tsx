"use client";

import Link from "next/link";
import type { Category, Restaurant } from "@/data/menu";
import { useCart } from "@/context/CartContext";
import { money } from "@/lib/utils";
import SmartImage from "@/components/SmartImage";
import OpenBadge from "@/components/OpenBadge";
import QtyControl from "@/components/QtyControl";

export default function RestaurantView({ restaurant }: { restaurant: Restaurant }) {
  const { addItem, getQuantity, setQuantity } = useCart();

  // Agrupa los platos por categoría, en el orden en que aparecen
  const groups = restaurant.dishes.reduce<{ category: Category; dishes: Restaurant["dishes"] }[]>(
    (acc, dish) => {
      const g = acc.find((x) => x.category === dish.category);
      if (g) g.dishes.push(dish);
      else acc.push({ category: dish.category, dishes: [dish] });
      return acc;
    },
    []
  );

  return (
    <main>
      {/* Portada del local */}
      <div className="relative">
        <SmartImage
          src={restaurant.image}
          alt={`Foto de ${restaurant.name}`}
          placeholderLabel={restaurant.name}
          className="h-48 w-full"
        />
        <Link
          href="/"
          aria-label="Volver al inicio"
          className="absolute left-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand-cocoa shadow-card"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      </div>

      <section className="-mt-6 rounded-t-3xl bg-brand-cream px-4 pt-5">
        <div className="flex items-start justify-between gap-2">
          <h1 className="font-display text-2xl font-extrabold leading-tight">{restaurant.name}</h1>
          <OpenBadge restaurant={restaurant} />
        </div>
        <p className="mt-1 text-sm text-brand-ink/70">{restaurant.description}</p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl bg-white p-3 shadow-card">
            <p className="text-xs text-brand-ink/60">Horario</p>
            <p className="font-semibold text-brand-cocoa">{restaurant.schedule}</p>
          </div>
          <div className="rounded-xl bg-white p-3 shadow-card">
            <p className="text-xs text-brand-ink/60">Entrega estimada</p>
            <p className="font-semibold text-brand-cocoa">{restaurant.deliveryTime}</p>
          </div>
        </div>
      </section>

      {/* Menú */}
      <section className="space-y-6 px-4 pb-6 pt-6">
        {groups.map((group) => (
          <div key={group.category}>
            <h2 className="mb-3 font-display text-lg font-bold">{group.category}</h2>
            <ul className="space-y-3">
              {group.dishes.map((dish) => {
                const qty = getQuantity(dish.id);
                return (
                  <li key={dish.id} className="flex gap-3 rounded-2xl bg-white p-3 shadow-card">
                    <SmartImage
                      src={dish.image}
                      alt={`Foto de ${dish.name}`}
                      className="h-24 w-24 shrink-0 rounded-xl"
                    />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <h3 className="font-semibold leading-tight">{dish.name}</h3>
                      <p className="mt-0.5 line-clamp-2 text-xs text-brand-ink/65">{dish.description}</p>
                      <div className="mt-auto flex items-center justify-between pt-2">
                        <span className="font-display text-lg font-bold text-brand-cocoa">{money(dish.price)}</span>
                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => addItem(restaurant, dish)}
                            className="h-10 rounded-full bg-brand-cocoa px-4 text-sm font-bold text-white active:scale-95"
                          >
                            Agregar
                          </button>
                        ) : (
                          <QtyControl
                            size="sm"
                            label={dish.name}
                            quantity={qty}
                            onDecrease={() => setQuantity(dish.id, qty - 1)}
                            onIncrease={() => addItem(restaurant, dish)}
                          />
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>
    </main>
  );
}
