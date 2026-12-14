"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import {
  ADS_CONFIG,
  BUSINESS_GROUPS,
  DELIVERY_ZONES,
  ERRAND_STORE,
  groupInfo,
  kindInfo,
  kindsOf,
  type BusinessGroup,
  type BusinessKind,
  type Restaurant,
} from "@/data/menu";
import { useRestaurants } from "@/lib/data";
import { money, normalize } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import AdCard from "@/components/AdCard";
import BannerCarousel from "@/components/BannerCarousel";
import OpenBadge from "@/components/OpenBadge";
import SmartImage from "@/components/SmartImage";

/** Colores del grupo y dibujo del tipo de cada local. */
function styleOf(r: Restaurant) {
  const k = kindInfo(r.kind);
  const g = groupInfo(k.group);
  return { bg: g.bg, tile: g.tile, emoji: k.emoji };
}

/** Cuántos locales se muestran en "Cerca de ti" antes de tocar "Ver todo". */
const FIRST_ROWS = 6;

const MIN_FEE = DELIVERY_ZONES.length ? Math.min(...DELIVERY_ZONES.map((z) => z.fee)) : 0;

export default function HomeView() {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<BusinessGroup | null>(null);
  const [kind, setKind] = useState<BusinessKind | null>(null);
  const [showAll, setShowAll] = useState(false);
  const { restaurants: allStores, loading } = useRestaurants();
  // El local interno de mandados no se muestra en las listas
  const restaurants = useMemo(() => allStores.filter((r) => r.id !== ERRAND_STORE.id), [allStores]);
  const auth = useAuth();
  const rawName = (auth.profile?.full_name || "").trim().split(/\s+/)[0] ?? "";
  const firstName = rawName ? rawName.charAt(0).toUpperCase() + rawName.slice(1).toLowerCase() : "";

  // Filtra locales por tipo de negocio y por texto (nombre del local, un producto o su categoría)
  const results = useMemo(() => {
    const q = normalize(query);
    return restaurants
      .map((r) => {
        if (!matchesFilter(r)) return null;
        if (!q) return { restaurant: r, matches: [] as string[] };
        const nameMatch = normalize(r.name).includes(q) || normalize(r.description).includes(q);
        const matches = r.dishes
          .filter((d) => normalize(d.name).includes(q) || normalize(d.category).includes(q))
          .map((d) => d.name);
        if (!nameMatch && matches.length === 0) return null;
        return { restaurant: r, matches };
      })
      .filter((x): x is { restaurant: Restaurant; matches: string[] } => x !== null);
  }, [query, group, kind, restaurants]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of restaurants) {
      const k = kindInfo(r.kind);
      c[k.id] = (c[k.id] ?? 0) + 1;
      c[k.group] = (c[k.group] ?? 0) + 1;
    }
    return c;
  }, [restaurants]);

  // Promociones que publican los propios locales desde su panel
  const localPromos = useMemo(
    () =>
      restaurants.flatMap((r) =>
        (r.promotions ?? [])
          .filter(() => matchesFilter(r))
          .map((p) => ({ restaurant: r, promo: p })),
      ),
    [restaurants, group, kind],
  );

  const searching = query.trim().length > 0;
  const visible = searching || showAll ? results : results.slice(0, FIRST_ROWS);

  function matchesFilter(r: Restaurant) {
    const k = kindInfo(r.kind);
    if (kind) return k.id === kind;
    if (group) return k.group === group;
    return true;
  }

  function pick(g: BusinessGroup | null, k: BusinessKind | null = null) {
    setGroup(g);
    setKind(k);
    setShowAll(false);
  }

  function openGroup(g: BusinessGroup, k: BusinessKind | null = null) {
    pick(g, k);
    requestAnimationFrame(() => document.getElementById("locales")?.scrollIntoView({ behavior: "smooth" }));
  }

  const listTitle = kind ? kindInfo(kind).plural : group ? groupInfo(group).label : "Cerca de ti";
  const home = !group && !searching; // vista principal, sin filtros

  return (
    <main className="space-y-7 px-4 pb-10">
      {/* Saludo y buscador */}
      <section className="space-y-3 pt-1">
        <div>
          <p className="text-sm text-brand-ink/60">Hola, {firstName || "bienvenido"} 👋</p>
          <h1 className="font-display text-[1.75rem] font-extrabold leading-[1.1] tracking-tight text-brand-ink">
            ¿Qué necesitas hoy?
          </h1>
        </div>
        <label className="relative block">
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
            placeholder="Buscar locales o productos"
            className="h-12 w-full rounded-2xl border border-black/5 bg-white pl-12 pr-4 text-base shadow-card outline-none placeholder:text-[#8A8A93] focus:ring-2 focus:ring-brand-cocoa/30"
          />
        </label>
      </section>

      {/* Categorías: 4 grupos, livianos y en una sola fila */}
      {home && (
        <nav aria-label="Categorías" className="grid grid-cols-3 gap-3">
          {BUSINESS_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => openGroup(g.id)}
              className="flex flex-col items-center gap-1.5 rounded-2xl py-1 active:scale-95"
            >
              <span aria-hidden="true" className={`flex h-16 w-16 items-center justify-center rounded-2xl text-[2rem] ${g.tile}`}>
                {g.emoji}
              </span>
              <span className="text-center text-[12px] font-bold leading-tight text-brand-ink">{g.label}</span>
            </button>
          ))}
        </nav>
      )}

      {/* Dentro de un grupo: volver y sus tipos */}
      {group && !searching && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => pick(null)}
              aria-label="Volver al inicio"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#1D1D1F] shadow-card active:scale-95"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <h2 className="font-display text-2xl font-extrabold text-brand-ink">
              {groupInfo(group).emoji} {groupInfo(group).label}
            </h2>
          </div>
          {kindsOf(group).length > 1 && (
            <KindRow group={group} active={kind} counts={counts} onPick={(k) => pick(group, k === kind ? null : k)} />
          )}
          {group === "servicios" && <ErrandCard />}
        </section>
      )}

      {/* ¿Qué se te antoja? (tipos de comida) */}
      {home && (
        <section aria-labelledby="antojo-title" className="space-y-3">
          <h2 id="antojo-title" className="font-display text-lg font-extrabold text-brand-ink">
            ¿Qué se te antoja?
          </h2>
          <KindRow group="comida" active={null} counts={counts} onPick={(k) => openGroup("comida", k)} />
        </section>
      )}

      {/* Promociones y eventos (solo en el inicio, sin saturar) */}
      {home && (
        <section aria-labelledby="promos-title" className="space-y-3">
          <div className="flex items-end justify-between">
            <h2 id="promos-title" className="font-display text-lg font-extrabold text-brand-ink">
              Promociones y eventos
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
              {localPromos.slice(0, 8).map(({ restaurant, promo }) => {
                const s = styleOf(restaurant);
                return (
                  <Link
                    key={`${restaurant.id}-${promo.id}`}
                    href={`/local?id=${encodeURIComponent(restaurant.id)}`}
                    className="flex w-60 shrink-0 snap-start gap-3 rounded-2xl bg-white p-3 shadow-card active:scale-[0.98]"
                  >
                    <span aria-hidden="true" className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${s.tile} text-xl`}>
                      🎁
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[11px] font-bold text-[#E30613]">{restaurant.name}</span>
                      <span className="block truncate font-display text-[15px] font-bold text-[#1D1D1F]">{promo.title}</span>
                      <span className="line-clamp-1 text-xs text-[#1D1D1F]/60">{promo.description}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Locales */}
      <section id="locales" className="scroll-mt-20 space-y-3">
        <div className="flex items-end justify-between">
          <h2 className="font-display text-lg font-extrabold text-brand-ink">
            {loading ? "Cargando locales…" : searching ? (results.length > 0 ? "Resultados" : "Sin resultados") : kind ? kindInfo(kind).plural : group ? "Todos los locales" : listTitle}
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
              : `Todavía no hay locales en ${kind ? kindInfo(kind).plural : group ? groupInfo(group).label : "Al Toque"}.`}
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
          // Un solo anuncio en la lista, después del tercer local, para no saturar
          const ad = home && index === 2 && visible.length > 3 ? ADS_CONFIG.inlineAds[0] : null;
          return (
            <Fragment key={restaurant.id}>
              <StoreRow restaurant={restaurant} matches={matches} />
              {ad && <AdCard ad={ad} />}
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

/** Mandados: el cliente escribe lo que quiere que le lleven y se agrega al pedido. */
function ErrandCard() {
  const cart = useCart();
  const [what, setWhat] = useState("");
  const [where, setWhere] = useState("");
  const ok = what.trim().length >= 4;

  function order() {
    if (!ok) return;
    const name = `Mandado: ${what.trim().slice(0, 160)}${where.trim() ? ` · Comprar en: ${where.trim().slice(0, 60)}` : ""}`;
    const store = { id: ERRAND_STORE.id, name: ERRAND_STORE.name } as Restaurant;
    cart.addItem(store, { id: `m${Date.now()}`, name, description: "", price: 0, category: "Mandados", image: "" });
    setWhat("");
    setWhere("");
    cart.openCheckout();
  }

  return (
    <div className="space-y-3 rounded-3xl bg-white p-4 shadow-card">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#D9E8FD] text-2xl">
          🛵
        </span>
        <div>
          <p className="font-display text-lg font-extrabold leading-tight">¿Qué quieres que te llevemos?</p>
          <p className="text-xs text-[#1D1D1F]/60">Lo compramos o lo recogemos por ti y te lo llevamos.</p>
        </div>
      </div>
      <label className="block">
        <span className="sr-only">Qué quieres que te llevemos</span>
        <textarea
          value={what}
          onChange={(e) => setWhat(e.target.value)}
          rows={3}
          maxLength={160}
          placeholder="Ej: 2 panes de la panadería del parque y una cola de 3 litros"
          className="w-full resize-none rounded-2xl border border-black/10 bg-[#F6F6F8] p-3 text-base outline-none focus:ring-2 focus:ring-brand-cocoa/30"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-[#1D1D1F]/70">¿Dónde lo compramos o recogemos? (opcional)</span>
        <input
          value={where}
          onChange={(e) => setWhere(e.target.value)}
          maxLength={60}
          placeholder="Ej: Farmacia del centro"
          className="h-11 w-full rounded-2xl border border-black/10 bg-[#F6F6F8] px-3 text-base outline-none focus:ring-2 focus:ring-brand-cocoa/30"
        />
      </label>
      <p className="text-xs text-[#1D1D1F]/60">El valor de lo que compremos se paga al motorizado al recibirlo, más el envío.</p>
      <button
        type="button"
        onClick={order}
        disabled={!ok}
        className="flex h-12 w-full items-center justify-center rounded-2xl bg-brand-cocoa font-bold text-white active:scale-[0.99] disabled:opacity-50"
      >
        Pedir mandado
      </button>
    </div>
  );
}

/** Fila deslizable de tipos de negocio de un grupo (círculos con dibujo). */
function KindRow({
  group,
  active,
  counts,
  onPick,
}: {
  group: BusinessGroup;
  active: BusinessKind | null;
  counts: Record<string, number>;
  onPick: (k: BusinessKind) => void;
}) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
      {kindsOf(group).map((k) => {
        const on = active === k.id;
        return (
          <button
            key={k.id}
            type="button"
            onClick={() => onPick(k.id)}
            aria-pressed={on}
            className="flex w-[76px] shrink-0 flex-col items-center gap-1.5 active:scale-95"
          >
            <span
              aria-hidden="true"
              className={`flex h-16 w-16 items-center justify-center rounded-full text-[1.9rem] shadow-card ${
                on ? "bg-[#111114] ring-4 ring-[#E30613]/60" : "bg-white"
              }`}
            >
              {k.emoji}
            </span>
            <span className="text-center text-[12px] font-bold leading-tight text-brand-ink">{k.plural}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Fila compacta de un local, al estilo de la lista "Cerca de ti". */
function StoreRow({ restaurant, matches }: { restaurant: Restaurant; matches: string[] }) {
  const s = styleOf(restaurant);
  const topic = restaurant.dishes[0]?.category || kindInfo(restaurant.kind).label;
  const parts = [topic, restaurant.deliveryTime, MIN_FEE > 0 ? `Envío ${money(MIN_FEE)}` : ""].filter(Boolean);
  return (
    <Link
      href={`/local?id=${encodeURIComponent(restaurant.id)}`}
      className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card transition active:scale-[0.99]"
    >
      <span className={`relative flex h-[60px] w-[60px] shrink-0 items-center justify-center overflow-hidden rounded-xl ${restaurant.image ? "bg-white" : s.bg}`}>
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
