"use client";

import Link from "next/link";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

/** Clases base de los campos de formulario (16px para que el celular no haga zoom). */
export const inputClass =
  "h-12 w-full rounded-xl border-2 border-brand-sand bg-white px-3 text-base outline-none focus:border-brand-kraft focus:ring-2 focus:ring-brand-kraft/30 disabled:opacity-60";

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-brand-ink">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-brand-ink/60">{hint}</span>}
      {error && <span className="mt-1 block text-xs font-semibold text-red-700">{error}</span>}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      rows={3}
      {...props}
      className={`${inputClass} h-auto min-h-[84px] py-2 ${props.className ?? ""}`}
    />
  );
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

export function PrimaryButton({
  children,
  loading,
  className = "",
  ...rest
}: { loading?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand-cocoa px-5 font-bold text-white shadow-float transition active:scale-[0.99] disabled:opacity-60 ${className}`}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function SecondaryButton({ children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      className={`flex h-11 items-center justify-center gap-2 rounded-full bg-brand-sand px-4 text-sm font-bold text-brand-cocoa active:scale-95 disabled:opacity-60 ${className}`}
    >
      {children}
    </button>
  );
}

export function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
    />
  );
}

/** Barra superior de las pantallas secundarias: botón volver + título. */
export function PageTop({ title, back = "/", backLabel = "Volver" }: { title: string; back?: string; backLabel?: string }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <Link
        href={back}
        aria-label={backLabel}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-brand-cocoa shadow-card active:scale-95"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Link>
      <h1 className="font-display text-2xl font-extrabold leading-tight text-brand-ink">{title}</h1>
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl bg-white p-4 shadow-card ${className}`}>{children}</section>;
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "ok" | "error"; children: ReactNode }) {
  const styles = {
    info: "bg-brand-sand text-brand-ink",
    warn: "bg-amber-100 text-amber-900",
    ok: "bg-emerald-100 text-emerald-900",
    error: "bg-red-100 text-red-800",
  }[tone];
  return <p className={`rounded-xl px-3 py-2 text-sm ${styles}`}>{children}</p>;
}

export function LoadingScreen({ text = "Cargando…" }: { text?: string }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center gap-2 text-brand-ink/60">
      <Spinner /> {text}
    </div>
  );
}
