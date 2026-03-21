import { searchDrug, getPricesNearby } from "@/lib/precios-claros";
import { scrapeFarmacity } from "@/lib/farmacity-scraper";
import type { DrugPriceComparison, PharmacyBranch } from "@/types/prescription";

interface Location {
  lat: number;
  lng: number;
  locationUsed: "gps" | "fallback-bsas";
}

async function fetchOneDrug(drugName: string, location: Location): Promise<DrugPriceComparison> {
  const now = new Date().toISOString();
  let allBranches: PharmacyBranch[] = [];

  try {
    const eans = await searchDrug(drugName);
    if (eans.length > 0) {
      const results = await Promise.allSettled(
        eans.map((ean) => getPricesNearby(ean, { lat: location.lat, lng: location.lng }))
      );
      allBranches = results
        .filter((r): r is PromiseFulfilledResult<PharmacyBranch[]> => r.status === "fulfilled")
        .flatMap((r) => r.value);
    }
  } catch {
    // Precios Claros unavailable — fall through to scraper
  }

  // Deduplicate by chain+branchName, keep lowest price
  const seen = new Map<string, PharmacyBranch>();
  for (const b of allBranches) {
    const key = `${b.chain}::${b.branchName}`;
    const existing = seen.get(key);
    if (!existing || (b.price ?? Infinity) < (existing.price ?? Infinity)) {
      seen.set(key, b);
    }
  }
  allBranches = [...seen.values()];

  // Fallback: scrape Farmacity if no results yet
  if (allBranches.length === 0) {
    const scraped = await scrapeFarmacity(drugName);
    if (scraped) allBranches.push(scraped);
  }

  if (allBranches.length === 0) {
    return { drugName, bestPerChain: [], allBranches: [], queriedAt: now, locationUsed: location.locationUsed, found: false };
  }

  // Sort allBranches by distanceKm (nulls last)
  allBranches.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));

  // bestPerChain: cheapest branch per chain, sorted cheapest first
  const chains = [...new Set(allBranches.map((b) => b.chain))];
  const bestPerChain = chains
    .map((chain) => {
      const chainBranches = allBranches.filter((b) => b.chain === chain);
      return chainBranches.reduce((best, b) => (b.price ?? Infinity) < (best.price ?? Infinity) ? b : best);
    })
    .sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));

  return { drugName, bestPerChain, allBranches, queriedAt: now, locationUsed: location.locationUsed, found: true };
}

export async function fetchPrices(drugNames: string[], location: Location): Promise<DrugPriceComparison[]> {
  return Promise.all(drugNames.map((name) => fetchOneDrug(name, location)));
}
