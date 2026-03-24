import { searchFarmacityApi } from "@/lib/farmacity-api";
import { scrapeFarmacity } from "@/lib/farmacity-scraper";
import { searchAlfabeta } from "@/lib/alfabeta-scraper";
import { getCached, setCached } from "@/lib/price-cache";
import type { DrugPriceComparison, PharmacyBranch } from "@/types/prescription";

interface Location {
  lat: number;
  lng: number;
  locationUsed: "gps" | "fallback-bsas";
}

async function fetchFarmacity(drugName: string): Promise<PharmacyBranch[]> {
  try {
    const branches = await searchFarmacityApi(drugName);
    if (branches.length > 0) return branches;
  } catch (err) {
    console.error("[scraper] Farmacity API failed for", drugName, err);
  }

  const scraped = await scrapeFarmacity(drugName);
  return scraped ?? [];
}

function buildBestPerChain(branches: PharmacyBranch[]): PharmacyBranch[] {
  const byChain = new Map<string, PharmacyBranch>();
  for (const branch of branches) {
    const existing = byChain.get(branch.chain);
    if (
      !existing ||
      (branch.price ?? Infinity) < (existing.price ?? Infinity)
    ) {
      byChain.set(branch.chain, branch);
    }
  }
  return Array.from(byChain.values());
}

async function fetchOneDrug(
  drugName: string,
  location: Location,
): Promise<DrugPriceComparison> {
  const now = new Date().toISOString();

  const cached = getCached(drugName);
  if (cached) return cached;

  // Run Farmacity and Alfabeta in parallel
  const [farmacityBranches, alfabetaBranches] = await Promise.all([
    fetchFarmacity(drugName),
    searchAlfabeta(drugName),
  ]);

  const allBranches = [...farmacityBranches, ...alfabetaBranches].sort(
    (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity),
  );

  if (allBranches.length === 0) {
    return {
      drugName,
      bestPerChain: [],
      allBranches: [],
      queriedAt: now,
      locationUsed: location.locationUsed,
      found: false,
    };
  }

  const result: DrugPriceComparison = {
    drugName,
    bestPerChain: buildBestPerChain(allBranches),
    allBranches,
    queriedAt: now,
    locationUsed: location.locationUsed,
    found: true,
  };

  setCached(drugName, result);
  return result;
}

export async function fetchPrices(
  drugNames: string[],
  location: Location,
): Promise<DrugPriceComparison[]> {
  return Promise.all(drugNames.map((name) => fetchOneDrug(name, location)));
}
