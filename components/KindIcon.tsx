import { BUSINESS_KINDS } from "@/data/menu";

/** Íconos pequeños para cada tipo de negocio. */
export default function KindIcon({ kind, size = 16 }: { kind: string; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", "aria-hidden": true } as const;
  const st = { stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  switch (kind) {
    case "restaurante":
      return (
        <svg {...common}>
          <path d="M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 21V3c-2.5 1-4 4-4 8h4" {...st} />
        </svg>
      );
    case "supermercado":
      return (
        <svg {...common}>
          <path d="M3 4h2l2.4 11h10.2L20 8H6.2" {...st} />
          <circle cx="9" cy="19" r="1.5" fill="currentColor" />
          <circle cx="17" cy="19" r="1.5" fill="currentColor" />
        </svg>
      );
    case "licoreria":
      return (
        <svg {...common}>
          <path d="M10 2h4v5l2 3v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10l2-3V2Z" {...st} />
          <path d="M8 13h8" {...st} />
        </svg>
      );
    case "ferreteria":
      return (
        <svg {...common}>
          <path d="M14.5 6.5a4 4 0 0 0 5 5l-9 9a2.1 2.1 0 0 1-3-3l9-9a4 4 0 0 0-2-2Z" {...st} />
          <path d="M14.5 6.5 17 4l3 3-2.5 2.5" {...st} />
        </svg>
      );
    default: {
      const emoji = BUSINESS_KINDS.find((k) => k.id === kind)?.emoji;
      if (emoji)
        return (
          <span aria-hidden="true" style={{ fontSize: size, lineHeight: 1 }}>
            {emoji}
          </span>
        );
      return (
        <svg {...common}>
          <rect x="4" y="4" width="7" height="7" rx="1.5" {...st} />
          <rect x="13" y="4" width="7" height="7" rx="1.5" {...st} />
          <rect x="4" y="13" width="7" height="7" rx="1.5" {...st} />
          <rect x="13" y="13" width="7" height="7" rx="1.5" {...st} />
        </svg>
      );
    }
  }
}
