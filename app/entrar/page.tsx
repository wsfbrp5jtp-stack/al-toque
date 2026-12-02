import type { Metadata } from "next";
import AuthScreen from "@/components/AuthScreen";

export const metadata: Metadata = { title: "Entrar · Al Toque" };

export default function Page() {
  return <AuthScreen />;
}
