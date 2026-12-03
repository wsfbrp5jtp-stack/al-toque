import type { Metadata } from "next";
import RiderPanel from "@/components/RiderPanel";

export const metadata: Metadata = { title: "Motorizado · Al Toque" };

export default function Page() {
  return <RiderPanel />;
}
