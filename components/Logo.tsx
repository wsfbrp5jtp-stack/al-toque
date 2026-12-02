import { STORE_CONFIG } from "@/data/menu";

/** Logo de la marca: lee la imagen definida en STORE_CONFIG.logo. */
export default function Logo({ size = 40 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={STORE_CONFIG.logo}
      alt={`Logo de ${STORE_CONFIG.name}`}
      width={size}
      height={size}
      className="shrink-0"
      style={{ width: size, height: size }}
    />
  );
}
