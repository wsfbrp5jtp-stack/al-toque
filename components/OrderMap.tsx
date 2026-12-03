"use client";

import { useEffect, useRef, useState } from "react";
import { loadLeaflet, type LatLng, type LeafletLayer, type LeafletMap } from "@/lib/geo";

export interface MapPoint extends LatLng {
  kind: "tienda" | "casa";
  label: string;
  done?: boolean; // tienda ya lista (verde) o rechazada (gris)
  rejected?: boolean;
}

function pin(kind: MapPoint["kind"], color: string) {
  const emoji = kind === "casa" ? "🏠" : "🛍️";
  return `<div style="display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};box-shadow:0 2px 8px rgba(0,0,0,.35);border:2px solid #fff"><span style="transform:rotate(45deg);font-size:18px">${emoji}</span></div>`;
}

/** Mapa del pedido: tiendas → casa del cliente. */
export default function OrderMap({ points, height = 260 }: { points: MapPoint[]; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layers = useRef<LeafletLayer[]>([]);
  const [error, setError] = useState(false);
  const key = JSON.stringify(points);

  useEffect(() => {
    let alive = true;
    if (points.length === 0) return;
    loadLeaflet()
      .then((L) => {
        if (!alive || !box.current) return;
        if (!map.current) {
          map.current = L.map(box.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false });
          L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: "© OpenStreetMap",
          }).addTo(map.current);
        }
        layers.current.forEach((l) => l.remove());
        layers.current = [];
        const home = points.find((p) => p.kind === "casa");
        for (const p of points) {
          const color = p.kind === "casa" ? "#1D1D1F" : p.rejected ? "#9CA3AF" : p.done ? "#10B981" : "#E63946";
          const icon = L.divIcon({ html: pin(p.kind, color), className: "", iconSize: [38, 38], iconAnchor: [19, 38] });
          layers.current.push(L.marker([p.lat, p.lng], { icon }).bindPopup(p.label).addTo(map.current));
          if (home && p.kind === "tienda" && !p.rejected) {
            layers.current.push(
              L.polyline(
                [
                  [p.lat, p.lng],
                  [home.lat, home.lng],
                ],
                { color: "#E63946", weight: 4, opacity: 0.7, dashArray: "8 8" },
              ).addTo(map.current),
            );
          }
        }
        const bounds = points.map((p) => [p.lat, p.lng] as [number, number]);
        if (bounds.length === 1) map.current.setView(bounds[0], 16);
        else map.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 17 });
        setTimeout(() => map.current?.invalidateSize(), 200);
      })
      .catch(() => setError(true));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(
    () => () => {
      map.current?.remove();
      map.current = null;
    },
    [],
  );

  if (points.length === 0 || error) {
    return (
      <div
        className="flex items-center justify-center rounded-2xl bg-brand-sand p-4 text-center text-sm text-brand-ink/60"
        style={{ height: 120 }}
      >
        {error ? "No se pudo cargar el mapa. Revisa tu internet." : "El mapa aparece cuando hay ubicación de entrega."}
      </div>
    );
  }
  return <div ref={box} className="z-0 overflow-hidden rounded-2xl shadow-card" style={{ height }} />;
}
