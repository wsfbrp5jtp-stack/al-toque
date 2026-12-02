import type { Metadata } from "next";
import BusinessPanel from "@/components/BusinessPanel";

export const metadata: Metadata = { title: "Mi negocio · Al Toque" };

export default function Page() {
  return <BusinessPanel />;
}
