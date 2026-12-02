import Link from "next/link";
import type { Ad } from "@/data/menu";

interface Props {
  ad: Ad;
  variant?: "banner" | "inline" | "compact";
}

/** Tarjeta de anuncio reutilizable (banner superior, intercalado o en el carrito). */
export default function AdCard({ ad, variant = "inline" }: Props) {
  const isBanner = variant === "banner";
  const isCompact = variant === "compact";

  const wrapper = isBanner
    ? "bg-brand-cocoa text-white p-5"
    : isCompact
      ? "bg-brand-sand text-brand-ink p-3"
      : "bg-white text-brand-ink p-4 border-2 border-dashed border-brand-kraft";

  const action =
    ad.actionLabel && ad.actionUrl ? (
      ad.actionUrl.startsWith("http") ? (
        <a
          href={ad.actionUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={actionClass(isBanner)}
        >
          {ad.actionLabel}
        </a>
      ) : (
        <Link href={ad.actionUrl} className={actionClass(isBanner)}>
          {ad.actionLabel}
        </Link>
      )
    ) : null;

  return (
    <aside className={`rounded-2xl ${wrapper}`} aria-label={`${ad.label}: ${ad.title}`}>
      {ad.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={ad.image}
          alt={ad.title}
          className="mb-3 h-36 w-full rounded-xl object-cover"
        />
      )}
      <span
        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold tracking-widest ${
          isBanner ? "bg-brand-kraft text-brand-ink" : "bg-brand-cocoa text-white"
        }`}
      >
        {ad.label}
      </span>
      <p className={`mt-2 font-display font-extrabold leading-tight ${isBanner ? "text-2xl" : "text-lg"}`}>
        {ad.title}
      </p>
      <p className={`mt-1 text-sm ${isBanner ? "text-white/85" : "text-brand-ink/75"}`}>{ad.text}</p>
      {action && <div className="mt-3">{action}</div>}
    </aside>
  );
}

function actionClass(onDark: boolean) {
  return `inline-flex h-10 items-center rounded-full px-4 text-sm font-bold ${
    onDark ? "bg-white text-brand-cocoa" : "bg-brand-cocoa text-white"
  }`;
}
