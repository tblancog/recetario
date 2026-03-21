import type {
  DrugPriceComparison,
  PharmacyBranch,
  PharmacyName,
} from "@/types/prescription";

const CHAINS: PharmacyName[] = ["Farmacity", "Dr. Ahorro", "Vivo Más"];

const MOCK_BRANCHES: Record<PharmacyName, { branchName: string; address: string }[]> = {
  Farmacity: [
    { branchName: "Farmacity Palermo", address: "Av. Santa Fe 1234, CABA" },
    { branchName: "Farmacity Centro", address: "Av. Corrientes 456, CABA" },
  ],
  "Dr. Ahorro": [
    { branchName: "Dr. Ahorro Recoleta", address: "Av. Pueyrredón 800, CABA" },
    { branchName: "Dr. Ahorro Belgrano", address: "Av. Cabildo 1200, CABA" },
  ],
  "Vivo Más": [
    { branchName: "Vivo Más Almagro", address: "Av. Rivadavia 2200, CABA" },
    { branchName: "Vivo Más Flores", address: "Av. Rivadavia 5600, CABA" },
  ],
};

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash);
}

function mockPrice(seed: string): number {
  const hash = hashString(seed);
  return 1500 + (hash % 13501); // $1,500 – $15,000 ARS
}

export function generateMockPrices(
  drugNames: string[],
  locationUsed: "gps" | "fallback-bsas"
): DrugPriceComparison[] {
  const now = new Date().toISOString();

  return drugNames.map((drugName) => {
    const allBranches: PharmacyBranch[] = CHAINS.flatMap((chain) =>
      MOCK_BRANCHES[chain].map((branch, idx) => ({
        chain,
        branchName: branch.branchName,
        address: branch.address,
        price: mockPrice(`${drugName}-${chain}-${idx}`),
        distanceKm: 1.0 + hashString(`${drugName}-${chain}-${idx}-dist`) % 50 / 10,
        url: null,
        source: "mock" as const,
      }))
    );

    // Sort allBranches by distanceKm (nulls last — mock data always has distances)
    allBranches.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));

    // bestPerChain: cheapest branch per chain, sorted cheapest first
    const bestPerChain: PharmacyBranch[] = CHAINS.map((chain) => {
      const chainBranches = allBranches.filter((b) => b.chain === chain);
      return chainBranches.reduce((best, b) =>
        (b.price ?? Infinity) < (best.price ?? Infinity) ? b : best
      );
    }).sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));

    return {
      drugName,
      bestPerChain,
      allBranches,
      queriedAt: now,
      locationUsed,
      found: true,
    };
  });
}
