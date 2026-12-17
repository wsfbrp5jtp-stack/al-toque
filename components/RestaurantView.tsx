"use client";

import Link from "next/link";
import { useState } from "react";
import { kindInfo, readExtra, type BusinessKindInfo, type Category, type Dish, type Restaurant } from "@/data/menu";
import { cartKey, useCart } from "@/context/CartContext";
import { isClosedByOwner, money, normalize } from "@/lib/utils";
import KindIcon from "@/components/KindIcon";
import SmartImage from "@/components/SmartImage";
import OpenBadge from "@/components/OpenBadge";
import QtyControl from "@/components/QtyControl";

export default function RestaurantView({ restaurant }: { restaurant: Restaurant }) {
  const { addItem, getQuantity, setQuantity, countOfDish } = useCart();
  const [choosing, setChoosing] = useState<Dish | null>(null);
  const kind = kindInfo(restaurant.kind);
  const closed = isClosedByOwner(restaurant);
  const [query, setQuery] = useState("");
  const q = normalize(query);
  const visible = q
    ? restaurant.dishes.filter((d) => normalize(d.name).includes(q) || normalize(d.category).includes(q))
    : restaurant.dishes;
  const showSearch = restaurant.dishes.length > 8;

  // Agrupa los productos por categoría, en el orden en que aparecen
  const groups = visible.reduce<{ category: Category; dishes: Restaurant["dishes"] }[]>(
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
        <p className="mt-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-brand-cocoa">
          <KindIcon kind={kind.id} size={14} /> {kind.label}
        </p>
        <p className="mt-1 text-sm text-brand-ink/70">{restaurant.description}</p>
        {closed && (
          <p className="mt-3 rounded-xl bg-zinc-800 px-3 py-2 text-sm font-semibold text-white">
            🔒 Cerrado por ahora. Este local no está recibiendo pedidos, vuelve más tarde.
          </p>
        )}
        {kind.notice && (
          <p className="mt-3 rounded-xl bg-brand-ink px-3 py-2 text-sm font-semibold text-white">{kind.notice}</p>
        )}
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

      {/* Beneficios del local */}
      {restaurant.promotions && restaurant.promotions.length > 0 && (
        <section className="px-4 pt-5" aria-label="Beneficios">
          <ul className="space-y-2">
            {restaurant.promotions.map((p) => (
              <li key={p.id} className="flex gap-3 rounded-2xl border-2 border-dashed border-brand-kraft bg-white p-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-cocoa text-white" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                    <rect x="3" y="9" width="18" height="12" rx="2" stroke="currentColor" strokeWidth="2" />
                    <path d="M12 9v12M3 13h18M12 9C10 5 6.5 5 6.5 7.2S10 9 12 9Zm0 0c2-4 5.5-4 5.5-1.8S14 9 12 9Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                  </svg>
                </span>
                <span>
                  <span className="block font-bold leading-tight text-brand-ink">{p.title}</span>
                  {p.description && <span className="block text-sm text-brand-ink/65">{p.description}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Menú / productos */}
      <section className="space-y-6 px-4 pb-6 pt-6">
        {showSearch && (
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Buscar en ${restaurant.name}…`}
            aria-label={`Buscar ${kind.items}`}
            className="h-12 w-full rounded-full border border-brand-sand bg-white px-5 text-base outline-none placeholder:text-brand-ink/50 focus:border-brand-kraft focus:ring-2 focus:ring-brand-kraft/30"
          />
        )}
        {groups.length === 0 && (
          <p className="rounded-2xl bg-white p-4 text-sm text-brand-ink/70 shadow-card">
            {q
              ? `No encontramos ${kind.items} con “${query}”.`
              : kind.group === "comida"
                ? "Este local todavía está preparando su menú."
                : "Este local todavía está cargando sus productos."}
          </p>
        )}
        {groups.map((group) => (
          <div key={group.category}>
            <h2 className="mb-3 font-display text-lg font-bold">{group.category}</h2>
            <ul className="space-y-3">
              {group.dishes.map((dish) => {
                const key = cartKey(restaurant.id, dish.id);
                const qty = getQuantity(key);
                const ex = readExtra(kind, dish.extra);
                const prices = ex.priced.flatMap((p) => p.options.map((o) => o.price));
                const minPrice = prices.length ? Math.min(...prices) : dish.price;
                const inCart = ex.needsChoice ? countOfDish(restaurant.id, dish.id) : qty;
                return (
                  <li key={dish.id} className={`flex gap-3 rounded-2xl bg-white p-3 shadow-card ${dish.soldOut ? "opacity-60" : ""}`}>
                    <SmartImage
                      src={dish.image}
                      alt={`Foto de ${dish.name}`}
                      className={`h-24 w-24 shrink-0 rounded-xl ${dish.soldOut ? "grayscale" : ""}`}
                    />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <h3 className="font-semibold leading-tight">{dish.name}</h3>
                      <p className="mt-0.5 line-clamp-2 text-xs text-brand-ink/65">{dish.description}</p>
                      {(ex.texts.length > 0 || ex.options.length > 0 || ex.priced.length > 0) && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {ex.texts.map((t) => (
                            <span key={t.field.key} className="rounded-full bg-brand-sand px-2 py-0.5 text-[11px] font-semibold text-brand-ink/80">
                              {t.field.label}: {t.value}
                            </span>
                          ))}
                          {[...ex.priced.map((p) => ({ k: p.field.key, l: p.field.label, n: p.options.length })), ...ex.options.map((o) => ({ k: o.field.key, l: o.field.label, n: o.options.length }))].map((o) => (
                            <span key={o.k} className="rounded-full bg-brand-sand px-2 py-0.5 text-[11px] font-semibold text-brand-ink/80">
                              {o.n} {o.l.toLowerCase()}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="mt-auto flex items-center justify-between pt-2">
                        <span className="font-display text-lg font-bold text-brand-cocoa">
                          {ex.priced.length > 0 && prices.length > 1 && <span className="mr-1 text-xs font-semibold text-brand-ink/60">desde</span>}
                          {money(minPrice)}
                        </span>
                        {closed ? (
                          <span className="rounded-full bg-zinc-200 px-4 py-2 text-sm font-bold text-zinc-600">Cerrado</span>
                        ) : dish.soldOut ? (
                          <span className="rounded-full bg-red-100 px-4 py-2 text-sm font-bold text-red-700">Agotado</span>
                        ) : ex.needsChoice ? (
                          <button
                            type="button"
                            onClick={() => setChoosing(dish)}
                            className="h-10 rounded-full bg-brand-cocoa px-4 text-sm font-bold text-white active:scale-95"
                          >
                            {inCart > 0 ? `Elegir otro (${inCart})` : "Elegir"}
                          </button>
                        ) : qty === 0 ? (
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
                            onDecrease={() => setQuantity(key, qty - 1)}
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

      {choosing && (
        <ChoiceSheet
          kind={kind}
          dish={choosing}
          onClose={() => setChoosing(null)}
          onAdd={(choice) => {
            addItem(restaurant, choosing, choice);
            setChoosing(null);
          }}
        />
      )}
    </main>
  );
}

/** Hoja para elegir talla, tamaño, color… antes de agregar al carrito. */
function ChoiceSheet({
  kind,
  dish,
  onClose,
  onAdd,
}: {
  kind: BusinessKindInfo;
  dish: Dish;
  onClose: () => void;
  onAdd: (choice: { id: string; label: string; price: number }) => void;
}) {
  const ex = readExtra(kind, dish.extra);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const groups = [
    ...ex.priced.map((p) => ({ key: p.field.key, label: p.field.label, options: p.options.map((o) => ({ name: o.name, price: o.price as number | null })) })),
    ...ex.options.map((o) => ({ key: o.field.key, label: o.field.label, options: o.options.map((n) => ({ name: n, price: null as number | null })) })),
  ];
  const missing = groups.filter((g) => !picked[g.key]);
  const pricedGroup = ex.priced[0];
  const price = pricedGroup ? pricedGroup.options.find((o) => o.name === picked[pricedGroup.field.key])?.price ?? null : dish.price;
  const names = groups.map((g) => picked[g.key]).filter(Boolean);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={`Elegir opciones de ${dish.name}`}>
      <button type="button" aria-label="Cerrar" onClick={onClose} className="absolute inset-0 bg-black/50" />
      <div className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-brand-cream p-5 pb-8 shadow-float">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-extrabold leading-tight">{dish.name}</h2>
            {dish.description && <p className="mt-1 text-sm text-brand-ink/65">{dish.description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white shadow-card">
            ✕
          </button>
        </div>
        {groups.map((g) => (
          <fieldset key={g.key} className="mt-5">
            <legend className="mb-2 text-sm font-bold text-brand-ink">
              {g.label} <span className="font-semibold text-red-700">· obligatorio</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {g.options.map((o) => {
                const active = picked[g.key] === o.name;
                return (
                  <button
                    key={o.name}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPicked((p) => ({ ...p, [g.key]: o.name }))}
                    className={`min-h-11 rounded-2xl border-2 px-4 py-2 text-sm font-bold transition ${
                      active ? "border-brand-cocoa bg-brand-cocoa text-white" : "border-brand-sand bg-white text-brand-ink"
                    }`}
                  >
                    {o.name}
                    {o.price !== null && <span className={`ml-1.5 font-semibold ${active ? "text-white/85" : "text-brand-cocoa"}`}>{money(o.price)}</span>}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
        <button
          type="button"
          disabled={missing.length > 0 || price === null}
          onClick={() => price !== null && onAdd({ id: names.join("|"), label: names.join(" · "), price })}
          className="mt-6 flex h-14 w-full items-center justify-center rounded-2xl bg-brand-cocoa font-bold text-white disabled:opacity-50"
        >
          {missing.length > 0 ? `Elige ${missing[0].label.toLowerCase()}` : `Agregar · ${money(price ?? 0)}`}
        </button>
      </div>
    </div>
  );
}
