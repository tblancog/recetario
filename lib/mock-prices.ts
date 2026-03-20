import type { DrugPriceComparison, PharmacyName } from "@/types/prescription";

const PHARMACIES: PharmacyName[] = ["Farmacity", "Dr. Ahorro", "Vivo Más"];

/**
 * Simple string hash that produces a deterministic number.
 * Same input always returns the same hash.
 */
function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32-bit integer
  }
  return Math.abs(hash);
}

/**
 * Generate a deterministic mock price for a drug+pharmacy combination.
 * Range: $1,500 – $15,000 ARS.
 */
function mockPrice(drugName: string, pharmacy: string): number {
  const hash = hashString(`${drugName}-${pharmacy}`);
  const min = 1500;
  const max = 15000;
  return min + (hash % (max - min + 1));
}

export function generateMockPrices(drugNames: string[]): DrugPriceComparison[] {
  const now = new Date().toISOString();

  return drugNames.map((drugName) => ({
    drugName,
    prices: PHARMACIES.map((pharmacy) => ({
      pharmacy,
      price: mockPrice(drugName, pharmacy),
      url: null,
      isMockData: true,
    })),
    queriedAt: now,
  }));
}
