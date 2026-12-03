import type { Config } from "tailwindcss";

// Paleta de la marca Al Toque (logo de la moto roja)
const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./context/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          cream: "#F4F4F5", // fondo gris claro
          sand: "#FCE6E8", // fondos suaves
          kraft: "#F4A6AC", // rosado de acento (líneas de velocidad)
          kraftDark: "#B8000F", // rojo oscuro
          cocoa: "#E30613", // rojo intenso principal (textos y botones)
          ink: "#1D1D1F", // negro del logo
        },
      },
      fontFamily: {
        display: ["var(--font-outfit)", "system-ui", "sans-serif"],
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 2px 10px rgba(29, 29, 31, 0.08)",
        float: "0 10px 30px rgba(227, 6, 19, 0.35)",
      },
    },
  },
  plugins: [],
};

export default config;
