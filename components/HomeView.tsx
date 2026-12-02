"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { ADS_CONFIG, BUSINESS_KINDS, kindInfo, type BusinessKind, type Restaurant } from "@/data/menu";
import { useRestaurants } from "@/lib/data";
import { normalize } from "@/lib/utils";
import AdCard from "@/components/AdCard";
import BannerCarousel from "@/components/BannerCarousel";
import RestaurantCard from "@/components/RestaurantCard";
import KindIcon from "@/components/KindIcon";

type Filter = "todos" | BusinessKind;

export default function HomeView() {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Filter>("todos");
  const { restaurants, loading } = useRestaurants();

  // Filtra locales por tipo de negocio y por texto (nombre del local, un producto o su categoría)
  const results = useMemo(() => {
    const q = normalize(query);
    return restaurants.map((r) => {
      if (kind !== "todos" && kindInfo(r.kind).id !== kind) return null;
      if (!q) return { restaurant: r, matches: [] as string[] };
      const nameMatch = normalize(r.name).includes(q) || normalize(r.description).includes(q);
      const matches = r.dishes
        .filter((d) => normalize(d.name).includes(q) || normalize(d.category).includes(q))
        .map((d) => d.name);
      if (!nameMatch && matches.length === 0) return null;
      return { restaurant: r, matches };
    }).filter((x): x is { restaurant: Restaurant; matches: string[] } => x !== null);
  }, [query, kind, restaurants]);

  const filters: { id: Filter; label: string }[] = [
    { id: "todos", label: "Todos" },
    ...BUSINESS_KINDS.map((k) => ({ id: k.id, label: k.plural })),
  ];
  const kindLabel = kind === "todos" ? null : kindInfo(kind);

  return (
    <main className="space-y-5 px-4 pb-6">
      <BannerCarousel ads={ADS_CONFIG.topBanners} seconds={ADS_CONFIG.topBannerSeconds} />

      {/* Buscador */}
      <label className="relative block">
        <span className="sr-only">Buscar producto o local</span>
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
          placeholder="Busca un local o un producto…"
          className="h-12 w-full rounded-full border border-brand-sand bg-white pl-12 pr-4 text-base outline-none placeholder:text-brand-ink/50 focus:border-brand-kraft focus:ring-2 focus:ring-brand-kraft/30"
        />
      </label>

      {/* Filtros por tipo de negocio */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="tablist" aria-label="Tipo de negocio">
        {filters.map((f) => {
          const active = f.id === kind;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setKind(f.id)}
              className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition ${
                active ? "bg-brand-cocoa text-white" : "bg-white text-brand-cocoa shadow-card"
              }`}
            >
              <KindIcon kind={f.id} />
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Listado de locales con anuncios intercalados */}
      <section id="locales" className="space-y-4 scroll-mt-20">
        <h2 className="font-display text-xl font-bold text-brand-ink">
          {loading
            ? "Cargando locales…"
            : results.length > 0
              ? kindLabel
                ? kindLabel.plural
                : "Locales disponibles"
              : "Sin resultados"}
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
              ? `No encontramos locales o productos con “${query}”. Prueba con otra palabra.`
              : `Todavía no hay ${kindLabel ? kindLabel.plural.toLowerCase() : "locales"} en Al Toque.`}
            {!query && (
              <>
                {" "}
                <Link href="/entrar" className="font-semibold text-brand-cocoa underline">
                  ¿Tienes uno? Regístralo gratis
                </Link>
              </>
            )}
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
