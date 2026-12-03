import type { Metadata, Viewport } from "next";
import { Inter, Outfit } from "next/font/google";
import "./globals.css";
import { CartProvider } from "@/context/CartContext";
import { AuthProvider } from "@/context/AuthContext";
import CartBar from "@/components/CartBar";
import CheckoutSheet from "@/components/CheckoutSheet";
import ActiveOrderChip from "@/components/ActiveOrderChip";
import { STORE_CONFIG } from "@/data/menu";
import { THEME_SCRIPT } from "@/lib/themeScript";

const outfit = Outfit({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-outfit" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: `${STORE_CONFIG.name} · Comida a domicilio`,
  description: STORE_CONFIG.slogan,
  icons: { icon: STORE_CONFIG.logo, apple: "/icon-192.png" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: STORE_CONFIG.name, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#E30613",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" data-theme="dark" className={`${outfit.variable} ${inter.variable}`} suppressHydrationWarning>
      <head>
        {/* Aplica modo noche / claro antes de pintar, para que no parpadee */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="font-sans">
        <AuthProvider>
          <CartProvider>
            <div className="mx-auto min-h-screen max-w-md bg-brand-cream pb-28">{children}</div>
            <ActiveOrderChip />
            <CartBar />
            <CheckoutSheet />
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
