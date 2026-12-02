"use client";

import { Fragment, useMemo, useState } from "react";
import { ADS_CONFIG, CATEGORIES, type Category, type Restaurant } from "@/data/menu";
import { useRestaurants } from "@/lib/data";
import { normalize } from "@/lib/utils";
import AdCard from "@/components/AdCard";
import BannerCarousel from "@/components/BannerCarousel";
import RestaurantCard from "@/components/RestaurantCard";

type Filter = "Todos" | Category;

export default function HomeView() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Filter>("Todos");
  const { restaurants, loading } = useRestaurants();

  // Filtra locales por categoría y por texto (nombre del local o de un plato)
  const results = useMemo(() => {
    const q = normalize(query);
    return restaurants.map((r) => {
      const dishesInCategory =
        category === "Todos" ? r.dishes : r.dishes.filter((d) => d.category === category);
      if (dishesInCategory.length === 0) return null;
      if (!q) return { restaurant: r, matches: [] as string[] };
      const nameMatch = normalize(r.name).includes(q);
      const matches = dishesInCategory.filter((d) => normalize(d.name).includes(q)).map((d) => d.name);
      if (!nameMatch && matches.length === 0) return null;
      return { restaurant: r, matches };
    }).filter((x): x is { restaurant: Restaurant; matches: string[] } => x !== null);
  }, [query, category, restaurants]);

  return (
    <main className="space-y-5 px-4 pb-6">
      <BannerCarousel ads={ADS_CONFIG.topBanners} seconds={ADS_CONFIG.topBannerSeconds} />

      {/* Buscador */}
      <label className="relative block">
        <span className="sr-only">Buscar plato o local</span>
        <svg
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-brand-cocoa/60"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
          <path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Busca un plato o un local…"
          className="h-12 w-full rounded-full border border-brand-sand bg-white pl-12 pr-4 text-base outline-none placeholder:text-brand-ink/50 focus:border-brand-kraft focus:ring-2 focus:ring-brand-kraft/30"
        />
      </label>

      {/* Filtros por categoría */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="tablist" aria-label="Categorías">
        {CATEGORIES.map((c) => {
          const active = c === category;
          return (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCategory(c)}
              className={`h-10 shrink-0 rounded-full px-4 text-sm font-semibold transition ${
                active ? "bg-brand-cocoa text-white" : "bg-white text-brand-cocoa shadow-card"
              }`}
            >
              {c}
            </button>
          );
        })}
      </div>

      {/* Listado de locales con anuncios intercalados */}
      <section id="locales" className="space-y-4 scroll-mt-20">
        <h2 className="font-display text-xl font-bold text-brand-ink">
          {loading ? "Cargando locales…" : results.length > 0 ? "Locales disponibles" : "Sin resultados"}
        </h2>

        {loading && (
          <div className="space-y-4" aria-hidden="true">
            {[0, 1].map((i) => (
              <div key={i} className="h-56 animate-pulse rounded-2xl bg-white shadow-card" />
            ))}
          </div>
        )}

        {!loading && results.length === 0 && (
          <p className="rounded-2xl bg-white p-4 text-sm text-brand-ink/70 shadow-card">
            {query
              ? `No encontramos locales o platos con “${query}”. Prueba con otra palabra o categoría.`
              : "Todavía no hay locales en esta categoría."}
          </p>
        )}

        {results.map(({ restaurant, matches }, index) => {
          const showAd =
            ADS_CONFIG.inlineAds.length > 0 &&
            (index + 1) % ADS_CONFIG.inlineEvery === 0 &&
            index < results.length - 1;
          const ad =
            ADS_CONFIG.inlineAds[Math.floor(index / ADS_CONFIG.inlineEvery) % ADS_CONFIG.inlineAds.length];
          return (
            <Fragment key={restaurant.id}>
              <RestaurantCard restaurant={restaurant} matches={matches} />
              {showAd && <AdCard ad={ad} />}
            </Fragment>
          );
        })}

        {/* Siempre deja un anuncio al final si no se mostró ninguno */}
        {results.length > 0 && results.length < ADS_CONFIG.inlineEvery + 1 && ADS_CONFIG.inlineAds[0] && (
          <AdCard ad={ADS_CONFIG.inlineAds[0]} />
        )}
      </section>

    </main>
  );
}
