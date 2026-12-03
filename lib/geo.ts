/**
 * Ubicación (GPS del teléfono) y mapa (Leaflet + OpenStreetMap, cargado
 * desde internet solo cuando se necesita, sin instalar nada).
 */

export interface LatLng {
  lat: number;
  lng: number;
}

/** Pide la ubicación del teléfono. Devuelve null si la persona no da permiso. */
export function getCurrentPosition(): Promise<LatLng | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}

/** Enlace para abrir un punto en Google Maps (útil para el motorizado). */
export function mapsLink(p: LatLng): string {
  return `https://www.google.com/maps?q=${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
}

/* ------------------------------- Leaflet -------------------------------- */

const LEAFLET_VERSION = "1.9.4";
const BASE = `https://cdnjs.cloudflare.com/ajax/libs/leaflet/${LEAFLET_VERSION}`;

// Tipos mínimos de Leaflet que usamos (para no instalar el paquete)
export interface LeafletMap {
  fitBounds: (b: [number, number][], o?: { padding?: [number, number]; maxZoom?: number }) => void;
  setView: (c: [number, number], z: number) => void;
  remove: () => void;
  invalidateSize: () => void;
}
export interface LeafletLayer {
  addTo: (m: LeafletMap) => LeafletLayer;
  bindPopup: (html: string) => LeafletLayer;
  remove: () => void;
}
export interface LeafletLib {
  map: (el: HTMLElement, o?: Record<string, unknown>) => LeafletMap;
  tileLayer: (url: string, o?: Record<string, unknown>) => LeafletLayer;
  marker: (c: [number, number], o?: Record<string, unknown>) => LeafletLayer;
  polyline: (c: [number, number][], o?: Record<string, unknown>) => LeafletLayer;
  divIcon: (o: Record<string, unknown>) => unknown;
}

let loading: Promise<LeafletLib> | null = null;

/** Carga Leaflet una sola vez. */
export function loadLeaflet(): Promise<LeafletLib> {
  const w = window as unknown as { L?: LeafletLib };
  if (w.L) return Promise.resolve(w.L);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = `${BASE}/leaflet.css`;
    document.head.appendChild(css);
    const js = document.createElement("script");
    js.src = `${BASE}/leaflet.js`;
    js.async = true;
    js.onload = () => (w.L ? resolve(w.L) : reject(new Error("No cargó el mapa")));
    js.onerror = () => {
      loading = null;
      reject(new Error("No cargó el mapa"));
    };
    document.head.appendChild(js);
  });
  return loading;
}
