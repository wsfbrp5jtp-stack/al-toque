import type { Metadata } from "next";
import OrderTracking from "@/components/OrderTracking";

export const metadata: Metadata = { title: "Mi pedido · Al Toque" };

export default function Page() {
  return <OrderTracking />;
}
