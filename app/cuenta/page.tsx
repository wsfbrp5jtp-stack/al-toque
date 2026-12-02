import type { Metadata } from "next";
import AccountScreen from "@/components/AccountScreen";

export const metadata: Metadata = { title: "Mi cuenta · Al Toque" };

export default function Page() {
  return <AccountScreen />;
}
