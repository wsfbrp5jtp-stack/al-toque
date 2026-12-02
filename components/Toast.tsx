"use client";

import { useEffect, useRef } from "react";

/** Aviso pequeño que aparece unos segundos (ej. "Enlace copiado"). */
export default function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => done.current(), 2200);
    return () => clearTimeout(t);
  }, [message]);

  if (!message) return null;
  return (
    <div
      role="status"
      className="fixed left-1/2 top-4 z-[60] -translate-x-1/2 rounded-full bg-brand-ink px-4 py-2 text-sm font-semibold text-white shadow-float"
    >
      {message}
    </div>
  );
}
