"use client";

import { useState } from "react";

interface Props {
  src: string;
  alt: string;
  className?: string;
  /** Texto corto que se muestra en el recuadro de reemplazo. */
  placeholderLabel?: string;
}

/**
 * Muestra una imagen de /public. Si la ruta está vacía o el archivo aún
 * no existe, dibuja un recuadro de reemplazo limpio con los colores de la marca.
 */
export default function SmartImage({ src, alt, className = "", placeholderLabel }: Props) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center gap-1 bg-brand-sand text-brand-kraftDark ${className}`}
      >
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="3" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="9" cy="10" r="1.8" fill="currentColor" />
          <path d="M4 17l5-4 4 3 3-2 4 3" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
        {placeholderLabel && (
          <span className="px-2 text-center text-[11px] font-semibold leading-tight">{placeholderLabel}</span>
        )}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={`object-cover ${className}`} onError={() => setFailed(true)} />
  );
}
