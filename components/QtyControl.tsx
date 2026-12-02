"use client";

interface Props {
  quantity: number;
  onDecrease: () => void;
  onIncrease: () => void;
  label: string; // nombre del producto (accesibilidad)
  size?: "sm" | "md";
}

/** Control de cantidad con botones + y −. */
export default function QtyControl({ quantity, onDecrease, onIncrease, label, size = "md" }: Props) {
  const btn = size === "sm" ? "h-9 w-9 text-lg" : "h-11 w-11 text-xl";
  return (
    <div className="flex items-center gap-1 rounded-full bg-brand-sand p-1">
      <button
        type="button"
        onClick={onDecrease}
        aria-label={`Quitar uno de ${label}`}
        className={`${btn} flex items-center justify-center rounded-full bg-white font-bold text-brand-cocoa shadow-card active:scale-90`}
      >
        −
      </button>
      <span className="min-w-[2ch] text-center font-display text-base font-bold" aria-live="polite">
        {quantity}
      </span>
      <button
        type="button"
        onClick={onIncrease}
        aria-label={`Agregar uno más de ${label}`}
        className={`${btn} flex items-center justify-center rounded-full bg-brand-cocoa font-bold text-white active:scale-90`}
      >
        +
      </button>
    </div>
  );
}
