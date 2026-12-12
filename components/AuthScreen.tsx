"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth, type Role } from "@/context/AuthContext";
import { friendlyError } from "@/lib/supabase";
import { BUSINESS_GROUPS, kindInfo, kindsOf, type BusinessKind } from "@/data/menu";
import { Card, Field, Notice, PageTop, PrimaryButton, TextInput } from "@/components/ui";

type Mode = "entrar" | "registro";

/** A dónde va cada tipo de cuenta después de entrar. */
export function homeFor(role: Role | undefined) {
  if (role === "admin") return "/admin";
  if (role === "negocio") return "/negocio";
  if (role === "motorizado") return "/motorizado";
  return "/";
}

export default function AuthScreen() {
  const auth = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("entrar");
  const [role, setRole] = useState<"cliente" | "negocio" | "motorizado">("cliente");
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessKind, setBusinessKind] = useState<BusinessKind>("restaurante");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Si ya hay sesión, ir directo a su pantalla
  useEffect(() => {
    if (auth.ready && auth.profile) router.replace(homeFor(auth.profile.role));
  }, [auth.ready, auth.profile, router]);

  if (!auth.enabled) {
    return (
      <main className="page-enter px-4 pb-8 pt-4">
        <PageTop title="Mi cuenta" />
        <Notice>Muy pronto podrás crear tu cuenta de cliente o de negocio en Al Toque.</Notice>
      </main>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (mode === "registro") {
      if (fullName.trim().length < 2) return setError("Escribe tu nombre y apellido.");
      if (role === "negocio" && businessName.trim().length < 2) return setError("Escribe el nombre de tu negocio.");
      if (phone.replace(/\D/g, "").length < 9) return setError("Escribe un celular válido (ej. 0991234567).");
      if (password.length < 6) return setError("La contraseña debe tener al menos 6 caracteres.");
    }
    setBusy(true);
    try {
      if (mode === "entrar") {
        const p = await auth.signIn(email, password);
        router.replace(homeFor(p?.role));
      } else {
        const r = await auth.signUp(email, password, {
          role,
          full_name: fullName.trim(),
          phone: phone.trim(),
          business_name: role === "negocio" ? businessName.trim() : undefined,
          business_kind: role === "negocio" ? businessKind : undefined,
        });
        if (r.needsConfirm) {
          setInfo("¡Cuenta creada! Te enviamos un correo: abre el enlace para confirmarla y luego inicia sesión.");
          setMode("entrar");
        } else {
          router.replace(homeFor(r.profile?.role ?? role));
        }
      }
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page-enter px-4 pb-8 pt-4">
      <PageTop title={mode === "entrar" ? "Iniciar sesión" : "Crear cuenta"} />

      {/* Pestañas */}
      <div className="mb-4 grid grid-cols-2 rounded-full bg-brand-sand p-1" role="tablist">
        {(["entrar", "registro"] as Mode[]).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={`h-10 rounded-full text-sm font-bold transition ${
              mode === m ? "bg-white text-brand-cocoa shadow-card" : "text-brand-ink/60"
            }`}
          >
            {m === "entrar" ? "Ya tengo cuenta" : "Soy nuevo"}
          </button>
        ))}
      </div>

      <Card>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {mode === "registro" && (
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-brand-ink">¿Cómo vas a usar Al Toque?</legend>
              <div className="grid grid-cols-3 gap-2">
                <RoleOption
                  active={role === "cliente"}
                  onClick={() => setRole("cliente")}
                  title="Cliente"
                  text="Pido a domicilio"
                  icon={<BagIcon />}
                />
                <RoleOption
                  active={role === "negocio"}
                  onClick={() => setRole("negocio")}
                  title="Negocio"
                  text="Vendo en la app"
                  icon={<StoreIcon />}
                />
                <RoleOption
                  active={role === "motorizado"}
                  onClick={() => setRole("motorizado")}
                  title="Motorizado"
                  text="Hago entregas"
                  icon={<span className="text-xl leading-none">🛵</span>}
                />
              </div>
            </fieldset>
          )}

          {mode === "registro" && (
            <Field label="Tu nombre y apellido">
              <TextInput value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" placeholder="María Pérez" />
            </Field>
          )}
          {mode === "registro" && role === "negocio" && (
            <fieldset>
              <legend className="mb-1 text-sm font-semibold text-brand-ink">¿A qué categoría pertenece tu negocio o emprendimiento?</legend>
              <p className="mb-3 text-xs text-brand-ink/60">Así te mostramos un panel con los datos que necesitas para publicar tus productos.</p>
              <div className="space-y-4">
                {BUSINESS_GROUPS.map((g) => (
                  <div key={g.id}>
                    <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-brand-ink/60">
                      {g.emoji} {g.label}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {kindsOf(g.id).map((k) => {
                        const active = businessKind === k.id;
                        return (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() => setBusinessKind(k.id)}
                            aria-pressed={active}
                            className={`flex min-h-12 items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left text-sm font-bold leading-tight transition ${
                              active ? "border-brand-cocoa bg-brand-sand text-brand-cocoa" : "border-brand-sand bg-white text-brand-ink"
                            }`}
                          >
                            <span aria-hidden="true" className="text-lg">{k.emoji}</span>
                            {k.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>
          )}
          {mode === "registro" && role === "negocio" && (
            <Field label="Nombre del negocio" hint="Así aparecerá en la app cuando te aprobemos.">
              <TextInput
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder={kindInfo(businessKind).example}
              />
            </Field>
          )}
          {mode === "registro" && (
            <Field label="Celular (WhatsApp)">
              <TextInput value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" placeholder="0991234567" />
            </Field>
          )}
          <Field label="Correo">
            <TextInput value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" autoComplete="email" placeholder="tucorreo@gmail.com" />
          </Field>
          <Field label="Contraseña" hint={mode === "registro" ? "Mínimo 6 caracteres." : undefined}>
            <TextInput
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              autoComplete={mode === "entrar" ? "current-password" : "new-password"}
            />
          </Field>

          {error && <Notice tone="error">{error}</Notice>}
          {info && <Notice tone="ok">{info}</Notice>}

          <PrimaryButton type="submit" loading={busy}>
            {mode === "entrar"
              ? "Entrar"
              : role === "negocio"
                ? "Registrar mi negocio"
                : role === "motorizado"
                  ? "Registrarme como motorizado"
                  : "Crear mi cuenta"}
          </PrimaryButton>
        </form>
      </Card>

      {mode === "registro" && role === "negocio" && (
        <p className="mt-3 text-center text-xs text-brand-ink/60">
          Revisamos cada negocio antes de publicarlo. Mientras tanto ya puedes cargar tus productos y precios.
        </p>
      )}
    </main>
  );
}

function RoleOption({
  active,
  onClick,
  title,
  text,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  text: string;
  icon: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-2xl border-2 p-3 text-left transition ${
        active ? "border-brand-cocoa bg-brand-sand" : "border-brand-sand bg-white"
      }`}
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-brand-cocoa" aria-hidden="true">
        {icon}
      </span>
      <span className="mt-1 block font-display font-bold text-brand-ink">{title}</span>
      <span className="block text-xs text-brand-ink/65">{text}</span>
    </button>
  );
}

function BagIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <path d="M5 8h14l-1 12H6L5 8Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M9 10V7a3 3 0 0 1 6 0v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function StoreIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <path d="M4 9l1.5-5h13L20 9" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M4 9h16v2a2.7 2.7 0 0 1-5.3 0 2.7 2.7 0 0 1-5.4 0A2.7 2.7 0 0 1 4 11V9Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M5.5 13.5V20h13v-6.5M10 20v-4h4v4" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
