import type { PharmacyBranch, PharmacyName } from "@/types/prescription";

const BASE_URL = "https://d3e6htiiul5ek9.cloudfront.net";
// alt: https://api.preciosclaros.gob.ar
const TIMEOUT_MS = 2000;
const PRICES_TIMEOUT_MS = 3000;

// Maps Precios Claros banner names to our PharmacyName enum.
const BANNER_MAP: Record<string, PharmacyName> = {
  Farmacity: "Farmacity",
  "Dr. Ahorro": "Dr. Ahorro",
  "Vivo Más": "Vivo Más",
};

function haversineKm(
  lat1: number, lng1: number,
  lat2: number, lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Precios Claros HTTP ${res.status}`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resolve drug name → Precios Claros product IDs.
 * @returns Array of product IDs (empty if none found).
 * @throws If the API responds with a non-ok status or the request times out.
 */
export async function searchDrug(drugName: string): Promise<string[]> {
  const url = `${BASE_URL}/prod/productos?string=${encodeURIComponent(drugName)}&limit=10`;
  const res = await fetchWithTimeout(url, TIMEOUT_MS);
  const data = (await res.json()) as { productos?: { id: string }[] };
  return (data.productos ?? []).map((p) => p.id);
}

/**
 * Fetch nearby pharmacy branches with prices for a given product ID and location.
 * @returns Array of PharmacyBranch (empty if none found or chain is not in BANNER_MAP).
 * @throws If the API responds with a non-ok status or the request times out.
 */
export async function getPricesNearby(
  productId: string,
  location: { lat: number; lng: number }
): Promise<PharmacyBranch[]> {
  const url =
    `${BASE_URL}/prod/sucursales-productos?string=${encodeURIComponent(productId)}` +
    `&lat=${location.lat}&lng=${location.lng}&limit=50&offset=0`;
  const res = await fetchWithTimeout(url, PRICES_TIMEOUT_MS);
  const data = (await res.json()) as {
    sucursales?: {
      sucursalNombre: string;
      sucursalBanderaDescripcion: string;
      direccion: string;
      localidad: string;
      lat: number;
      lng: number;
      precio: number;
    }[];
  };

  return (data.sucursales ?? [])
    .filter((s) => BANNER_MAP[s.sucursalBanderaDescripcion] !== undefined)
    .map((s) => ({
      chain: BANNER_MAP[s.sucursalBanderaDescripcion],
      branchName: s.sucursalNombre,
      address: `${s.direccion}, ${s.localidad}`,
      price: s.precio,
      distanceKm:
        Math.round(
          haversineKm(location.lat, location.lng, s.lat, s.lng) * 10
        ) / 10,
      url: null,
      source: "precios-claros" as const,
    }));
}
