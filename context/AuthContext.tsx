"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import {
  db,
  getSession,
  signIn as apiSignIn,
  signOut as apiSignOut,
  signUp as apiSignUp,
  supabaseEnabled,
  type Session,
  type SignUpMeta,
} from "@/lib/supabase";

export type Role = "cliente" | "negocio" | "admin" | "motorizado";

export interface Profile {
  id: string;
  role: Role;
  full_name: string;
  phone: string;
  rider_approved?: boolean;
}

interface AuthValue {
  /** true cuando ya sabemos si hay sesión o no. */
  ready: boolean;
  enabled: boolean;
  session: Session | null;
  profile: Profile | null;
  /** id del negocio del usuario (si es negocio). */
  businessId: string | null;
  signIn: (email: string, password: string) => Promise<Profile | null>;
  signUp: (email: string, password: string, meta: SignUpMeta) => Promise<{ needsConfirm: boolean; profile: Profile | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

async function fetchProfile(userId: string) {
  const [profiles, businesses] = await Promise.all([
    db<Profile[]>(`profiles?id=eq.${userId}&select=id,role,full_name,phone,rider_approved`),
    db<{ id: string }[]>(`businesses?owner_id=eq.${userId}&select=id&limit=1`),
  ]);
  return { profile: profiles[0] ?? null, businessId: businesses[0]?.id ?? null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!supabaseEnabled);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [businessId, setBusinessId] = useState<string | null>(null);

  const load = useCallback(async (s: Session | null) => {
    setSession(s);
    if (!s) {
      setProfile(null);
      setBusinessId(null);
      return null;
    }
    try {
      const r = await fetchProfile(s.user.id);
      setProfile(r.profile);
      setBusinessId(r.businessId);
      return r.profile;
    } catch {
      setProfile(null);
      setBusinessId(null);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!supabaseEnabled) return;
    getSession()
      .then(load)
      .finally(() => setReady(true));
  }, [load]);

  const signIn = useCallback(
    async (email: string, password: string) => load(await apiSignIn(email.trim(), password)),
    [load]
  );

  const signUp = useCallback(
    async (email: string, password: string, meta: SignUpMeta) => {
      const { session: s } = await apiSignUp(email.trim(), password, meta);
      const p = await load(s);
      return { needsConfirm: !s, profile: p };
    },
    [load]
  );

  const signOut = useCallback(async () => {
    await apiSignOut();
    await load(null);
  }, [load]);

  const refreshProfile = useCallback(async () => {
    await load(await getSession());
  }, [load]);

  return (
    <AuthContext.Provider
      value={{ ready, enabled: supabaseEnabled, session, profile, businessId, signIn, signUp, signOut, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
