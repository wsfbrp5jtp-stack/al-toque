import type { Metadata } from "next";
import LocalScreen from "@/components/LocalScreen";

export const metadata: Metadata = { title: "Al Toque · Comida a domicilio" };

export default function Page() {
  return <LocalScreen />;
}
