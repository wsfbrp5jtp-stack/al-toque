"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Ad } from "@/data/menu";
import AdCard from "@/components/AdCard";

interface Props {
  ads: Ad[];
  /** Segundos que se muestra cada anuncio antes de deslizar al siguiente. */
  seconds?: number;
}

/**
 * Carrusel de anuncios del inicio. Se desliza solo hacia la izquierda
 * y vuelve al primero sin saltar hacia atrás (usa una copia del primero al final).
 * También se puede deslizar con el dedo o tocando los puntitos.
 */
export default function BannerCarousel({ ads, seconds = 4 }: Props) {
  const count = ads.length;
  const [index, setIndex] = useState(0); // 0..count (count = copia del primero)
  const [animate, setAnimate] = useState(true);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);

  const next = useCallback(() => {
    setAnimate(true);
    setIndex((i) => (i >= count ? 1 : i + 1));
  }, [count]);

  const prev = useCallback(() => {
    setAnimate(true);
    setIndex((i) => (i <= 0 ? count - 1 : i - 1));
  }, [count]);

  // Avance automático hacia la izquierda
  useEffect(() => {
    if (count < 2 || paused) return;
    const reduce =
      typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const t = window.setInterval(next, Math.max(2, seconds) * 1000);
    return () => window.clearInterval(t);
  }, [count, paused, seconds, next]);

  // Al llegar a la copia del primero, volver al primero real sin animación
  function onTransitionEnd() {
    if (index === count) {
      setAnimate(false);
      setIndex(0);
    }
  }

  // Reactivar la animación después del salto invisible
  useEffect(() => {
    if (!animate) {
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setAnimate(true)));
      return () => cancelAnimationFrame(id);
    }
  }, [animate]);

  if (count === 0) return null;
  if (count === 1) return <Slide ad={ads[0]} />;

  const slides = [...ads, ads[0]];
  const active = index % count;

  return (
    <section
      aria-roledescription="carrusel"
      aria-label="Anuncios"
      className="relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => {
        touchX.current = e.touches[0].clientX;
        setPaused(true);
      }}
      onTouchEnd={(e) => {
        const start = touchX.current;
        touchX.current = null;
        setPaused(false);
        if (start === null) return;
        const dx = e.changedTouches[0].clientX - start;
        if (dx < -40) next();
        else if (dx > 40) prev();
      }}
    >
      <div className="overflow-hidden rounded-2xl">
        <div
          className="flex"
          style={{
            transform: `translateX(-${index * 100}%)`,
            transition: animate ? "transform 600ms cubic-bezier(0.22, 0.61, 0.36, 1)" : "none",
          }}
          onTransitionEnd={onTransitionEnd}
        >
          {slides.map((ad, i) => (
            <div
              key={i}
              className="grid w-full shrink-0"
              aria-hidden={i % count !== active || i === count}
            >
              <Slide ad={ad} />
            </div>
          ))}
        </div>
      </div>

      {/* Puntitos */}
      <div className="mt-2 flex justify-center gap-1.5">
        {ads.map((ad, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Ver anuncio ${i + 1}: ${ad.title}`}
            aria-current={i === active}
            onClick={() => {
              setAnimate(true);
              setIndex(i);
            }}
            className="flex h-6 items-center px-0.5"
          >
            <span
              className={`block h-2 rounded-full transition-all duration-300 ${
                i === active ? "w-6 bg-brand-cocoa" : "w-2 bg-brand-cocoa/25"
              }`}
            />
          </button>
        ))}
      </div>
    </section>
  );
}

/** Un anuncio del carrusel: imagen completa si tiene imagen, o tarjeta roja con texto. */
function Slide({ ad }: { ad: Ad }) {
  if (ad.image) {
    const content = (
      <div className="relative min-h-[180px] overflow-hidden rounded-2xl bg-brand-sand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ad.image} alt={ad.title} className="absolute inset-0 h-full w-full object-cover" />
        <span className="absolute left-3 top-3 rounded-full bg-brand-ink/80 px-2 py-0.5 text-[10px] font-bold tracking-widest text-white">
          {ad.label}
        </span>
      </div>
    );
    if (ad.actionUrl) {
      return (
        <a
          href={ad.actionUrl}
          target={ad.actionUrl.startsWith("http") ? "_blank" : undefined}
          rel="noopener noreferrer"
          className="grid"
          aria-label={ad.actionLabel ?? ad.title}
        >
          {content}
        </a>
      );
    }
    return content;
  }
  return (
    <div className="grid min-h-[180px]">
      <AdCard ad={ad} variant="banner" />
    </div>
  );
}
