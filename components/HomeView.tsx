"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import {
  ADS_CONFIG,
  DELIVERY_ZONES,
  kindInfo,
  type BusinessKind,
  type Restaurant,
} from "@/data/menu";
import { useRestaurants } from "@/lib/data";
import { money, normalize } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import AdCard from "@/components/AdCard";
import BannerCarousel from "@/components/BannerCarousel";
import OpenBadge from "@/components/OpenBadge";
import SmartImage from "@/components/SmartImage";

type Filter = "todos" | BusinessKind;

/** Cómo se ve cada tipo de negocio en el inicio (color, dibujo y textos cortos). */
const KIND_STYLE: Record<BusinessKind, { chip: string; title: string; sub: string; emoji: string; bg: string; tile: string }> = {
  restaurante: { chip: "Comida", title: "Restaurantes", sub: "Comida a domicilio", emoji: "🍔", bg: "bg-[#FF8A1F]", tile: "bg-[#FFE7CF]" },
  supermercado: { chip: "Súper", title: "Supermercados", sub: "Tu compra diaria", emoji: "🛒", bg: "bg-[#1FA45B]", tile: "bg-[#D3F2DF]" },
  licoreria: { chip: "Licorería", title: "Licorerías", sub: "+18 años", emoji: "🍾", bg: "bg-[#7B3FE4]", tile: "bg-[#E7DCFB]" },
  ferreteria: { chip: "Ferretería", title: "Ferreterías", sub: "Todo para tu casa", emoji: "🔨", bg: "bg-[#2F7BEB]", tile: "bg-[#D9E8FD]" },
};
const KINDS = Object.keys(KIND_STYLE) as BusinessKind[];

/** Cuántos locales se muestran en "Cerca de ti" antes de tocar "Ver todo". */
const FIRST_ROWS = 6;

const MIN_FEE = DELIVERY_ZONES.length ? Math.min(...DELIVERY_ZONES.map((z) => z.fee)) : 0;

export default function HomeView() {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Filter>("todos");
  const [showAll, setShowAll] = useState(false);
  const { restaurants, loading } = useRestaurants();
  const auth = useAuth();
  const rawName = (auth.profile?.full_name || "").trim().split(/\s+/)[0] ?? "";
  const firstName = rawName ? rawName.charAt(0).toUpperCase() + rawName.slice(1).toLowerCase() : "";

  // Filtra locales por tipo de negocio y por texto (nombre del local, un producto o su categoría)
  const results = useMemo(() => {
    const q = normalize(query);
    return restaurants
      .map((r) => {
        if (kind !== "todos" && kindInfo(r.kind).id !== kind) return null;
        if (!q) return { restaurant: r, matches: [] as string[] };
        const nameMatch = normalize(r.name).includes(q) || normalize(r.description).includes(q);
        const matches = r.dishes
          .filter((d) => normalize(d.name).includes(q) || normalize(d.category).includes(q))
          .map((d) => d.name);
        if (!nameMatch && matches.length === 0) return null;
        return { restaurant: r, matches };
      })
      .filter((x): x is { restaurant: Restaurant; matches: string[] } => x !== null);
  }, [query, kind, restaurants]);

  const countByKind = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of restaurants) c[kindInfo(r.kind).id] = (c[kindInfo(r.kind).id] ?? 0) + 1;
    return c;
  }, [restaurants]);

  // Promociones que publican los propios locales desde su panel
  const localPromos = useMemo(
    () =>
      restaurants.flatMap((r) =>
        (r.promotions ?? [])
          .filter(() => kind === "todos" || kindInfo(r.kind).id === kind)
          .map((p) => ({ restaurant: r, promo: p })),
      ),
    [restaurants, kind],
  );

  const searching = query.trim().length > 0;
  const visible = searching || showAll ? results : results.slice(0, FIRST_ROWS);

  function pickKind(k: Filter) {
    setKind(k);
    setShowAll(false);
  }

  function openKind(k: BusinessKind) {
    pickKind(k);
    requestAnimationFrame(() => document.getElementById("locales")?.scrollIntoView({ behavior: "smooth" }));
  }

  return (
    <main className="space-y-6 px-4 pb-8">
      {/* Saludo */}
      <section className="pt-1">
        <p className="text-sm text-brand-ink/60">Hola, {firstName || "bienvenido"} 👋</p>
        <h1 className="font-display text-[1.9rem] font-extrabold leading-[1.1] tracking-tight text-brand-ink">
          ¿Qué necesitas hoy?
        </h1>
      </section>

      {/* Buscador */}
      <label className="relative -mt-2 block">
        <span className="sr-only">Buscar tiendas o productos</span>
        <svg
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#8A8A93]"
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
          placeholder="Buscar tiendas o productos"
          className="h-12 w-full rounded-2xl border border-black/5 bg-white pl-12 pr-4 text-base shadow-card outline-none placeholder:text-[#8A8A93] focus:ring-2 focus:ring-brand-cocoa/30"
        />
      </label>

      {/* Filtros rápidos */}
      <div className="no-scrollbar -mx-4 -mt-2 flex gap-2 overflow-x-auto px-4" role="tablist" aria-label="Tipo de negocio">
        {(["todos", ...KINDS] as Filter[]).map((f) => {
          const active = f === kind;
          return (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => pickKind(f)}
              className={`h-10 shrink-0 rounded-full px-5 text-sm font-bold transition active:scale-95 ${
                active ? "bg-[#111114] text-white ring-1 ring-white/15" : "bg-white text-[#1D1D1F] shadow-card"
              }`}
            >
              {f === "todos" ? "Todo" : KIND_STYLE[f].chip}
            </button>
          );
        })}
      </div>

      {/* Tarjetas grandes de categorías */}
      {!searching && (
        <section aria-label="Categorías" className="grid grid-cols-2 gap-3">
          {KINDS.map((k) => {
            const s = KIND_STYLE[k];
            const n = countByKind[k] ?? 0;
            const sub = k === "restaurante" && n > 0 ? `${n} ${n === 1 ? "local" : "locales"}` : s.sub;
            return (
              <button
                key={k}
                type="button"
                onClick={() => openKind(k)}
                aria-label={`Ver ${s.title}`}
                className={`relative h-[104px] overflow-hidden rounded-2xl ${s.bg} p-3 text-left text-white shadow-card transition active:scale-[0.97] ${
                  kind === k ? "ring-4 ring-white/70" : ""
                }`}
              >
                <span className="block font-display text-[1.05rem] font-extrabold leading-tight">{s.title}</span>
                <span className="mt-0.5 block text-xs font-medium text-white/85">{sub}</span>
                <span
                  aria-hidden="true"
                  className="absolute -bottom-3 -right-3 flex h-[76px] w-[76px] items-center justify-center rounded-full bg-white/20 text-[2.4rem]"
                >
                  {s.emoji}
                </span>
              </button>
            );
          })}
        </section>
      )}

      {/* Promociones, anuncios y eventos */}
      {!searching && (
        <section aria-labelledby="promos-title" className="space-y-3">
          <div className="flex items-end justify-between">
            <h2 id="promos-title" className="font-display text-xl font-extrabold text-brand-ink">
              🔥 Promociones y eventos
            </h2>
            <a
              href={`https://wa.me/593967453583?text=${encodeURIComponent("Hola, quiero promocionar mi negocio o evento en Al Toque")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-bold text-[#E30613]"
            >
              Anúnciate
            </a>
          </div>

          <BannerCarousel ads={ADS_CONFIG.topBanners} seconds={ADS_CONFIG.topBannerSeconds} />

          {localPromos.length > 0 && (
            <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
              {localPromos.map(({ restaurant, promo }) => {
                const s = KIND_STYLE[kindInfo(restaurant.kind).id as BusinessKind] ?? KIND_STYLE.restaurante;
                return (
                  <Link
                    key={`${restaurant.id}-${promo.id}`}
                    href={`/local?id=${encodeURIComponent(restaurant.id)}`}
                    className="flex w-64 shrink-0 snap-start gap-3 rounded-2xl bg-white p-3 shadow-card active:scale-[0.98]"
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl ${s.tile} text-2xl`}
                    >
                      🎁
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[11px] font-extrabold uppercase tracking-wide text-[#E30613]">
                        Promo · {restaurant.name}
                      </span>
                      <span className="block truncate font-display text-[15px] font-bold text-[#1D1D1F]">{promo.title}</span>
                      <span className="line-clamp-2 text-xs text-[#1D1D1F]/65">{promo.description}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Cerca de ti / resultados */}
      <section id="locales" className="scroll-mt-20 space-y-3">
        <div className="flex items-end justify-between">
          <h2 className="font-display text-xl font-extrabold text-brand-ink">
            {loading
              ? "Cargando locales…"
              : searching
                ? results.length > 0
                  ? "Resultados"
                  : "Sin resultados"
                : kind === "todos"
                  ? "Cerca de ti"
                  : KIND_STYLE[kind].title}
          </h2>
          {!searching && !loading && results.length > FIRST_ROWS && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="text-sm font-bold text-[#E30613]">
              {showAll ? "Ver menos" : "Ver todo"}
            </button>
          )}
        </div>

        {loading && (
          <div className="space-y-3" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[84px] animate-pulse rounded-2xl bg-white shadow-card" />
            ))}
          </div>
        )}

        {!loading && results.length === 0 && (
          <p className="rounded-2xl bg-white p-4 text-sm text-brand-ink/70 shadow-card">
            {query
              ? `No encontramos locales o productos con “${query}”. Prueba con otra palabra.`
              : `Todavía no hay ${kind === "todos" ? "locales" : KIND_STYLE[kind].title.toLowerCase()} en Al Toque.`}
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

        {visible.map(({ restaurant, matches }, index) => {
          const showAd =
            ADS_CONFIG.inlineAds.length > 0 &&
            (index + 1) % (ADS_CONFIG.inlineEvery + 2) === 0 &&
            index < visible.length - 1;
          const ad =
            ADS_CONFIG.inlineAds[Math.floor(index / (ADS_CONFIG.inlineEvery + 2)) % ADS_CONFIG.inlineAds.length];
          return (
            <Fragment key={restaurant.id}>
              <StoreRow restaurant={restaurant} matches={matches} />
              {showAd && <AdCard ad={ad} />}
            </Fragment>
          );
        })}

        {!loading && !showAll && !searching && results.length > FIRST_ROWS && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="h-11 w-full rounded-2xl bg-white text-sm font-bold text-[#1D1D1F] shadow-card active:scale-[0.99]"
          >
            Ver los {results.length} locales
          </button>
        )}
      </section>
    </main>
  );
}

/** Fila compacta de un local, al estilo de la lista "Cerca de ti". */
function StoreRow({ restaurant, matches }: { restaurant: Restaurant; matches: string[] }) {
  const k = kindInfo(restaurant.kind).id as BusinessKind;
  const s = KIND_STYLE[k] ?? KIND_STYLE.restaurante;
  const topic = restaurant.dishes[0]?.category || kindInfo(restaurant.kind).label;
  const parts = [topic, restaurant.deliveryTime, MIN_FEE > 0 ? `Envío ${money(MIN_FEE)}` : ""].filter(Boolean);
  return (
    <Link
      href={`/local?id=${encodeURIComponent(restaurant.id)}`}
      className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card transition active:scale-[0.99]"
    >
      <span className={`relative flex h-[60px] w-[60px] shrink-0 items-center justify-center overflow-hidden rounded-xl ${s.bg}`}>
        {restaurant.image ? (
          <SmartImage
            src={restaurant.image}
            alt=""
            placeholderLabel={restaurant.name}
            className="h-full w-full"
          />
        ) : (
          <span aria-hidden="true" className="text-[1.9rem]">
            {s.emoji}
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className="truncate font-display text-[1.05rem] font-bold leading-tight text-[#1D1D1F]">
            {restaurant.name}
          </span>
          <OpenBadge restaurant={restaurant} />
        </span>
        <span className="mt-0.5 block truncate text-[13px] text-[#1D1D1F]/60">{parts.join(" · ")}</span>
        {matches.length > 0 && (
          <span className="mt-1 block truncate rounded-md bg-[#F1F1F3] px-2 py-0.5 text-xs text-[#1D1D1F]/80">
            Coincide: {matches.slice(0, 3).join(", ")}
            {matches.length > 3 ? "…" : ""}
          </span>
        )}
      </span>
    </Link>
  );
}
