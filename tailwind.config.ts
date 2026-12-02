import type { Config } from "tailwindcss";

// Paleta de la marca Al Toque (logo de la bolsa de papel kraft)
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
          cream: "#FAF6F1", // fondo
          sand: "#F1E6D8", // fondos suaves
          kraft: "#C8955F", // bolsa
          kraftDark: "#A97640", // pliegue de la bolsa
          cocoa: "#5C3B28", // color principal (textos y botones)
          ink: "#2B1D14", // textos fuertes
        },
      },
      fontFamily: {
        display: ["var(--font-outfit)", "system-ui", "sans-serif"],
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 2px 10px rgba(92, 59, 40, 0.08)",
        float: "0 10px 30px rgba(92, 59, 40, 0.30)",
      },
    },
  },
  plugins: [],
};

export default config;
