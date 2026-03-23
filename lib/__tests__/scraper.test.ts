import { describe, it, expect, vi, beforeEach } from "vitest";
import { fetchPrices } from "@/lib/scraper";

const LOCATION = { lat: -34.6037, lng: -58.3816, locationUsed: "fallback-bsas" as const };

vi.mock("@/lib/farmacity-api", () => ({
  searchFarmacityApi: vi.fn(),
}));
vi.mock("@/lib/farmacity-scraper", () => ({
  scrapeFarmacity: vi.fn(),
}));
vi.mock("@/lib/price-cache", () => {
  const store = new Map<string, unknown>();
  return {
    getCached: vi.fn((name: string) => store.get(name.toLowerCase().trim()) ?? null),
    setCached: vi.fn((name: string, data: unknown) => { store.set(name.toLowerCase().trim(), data); }),
  };
});

describe("fetchPrices", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses Farmacity VTEX API as primary source", async () => {
    const { searchFarmacityApi } = await import("@/lib/farmacity-api");
    vi.mocked(searchFarmacityApi).mockResolvedValue([
      { chain: "Farmacity", branchName: "Ibupirac 400mg", address: "", price: 3000, distanceKm: null, url: "https://farmacity.com/ibu", source: "farmacity" },
    ]);

    const result = await fetchPrices(["Ibuprofeno"], LOCATION);
    expect(result[0].found).toBe(true);
    expect(result[0].allBranches[0].source).toBe("farmacity");
  });

  it("falls back to scraper when API fails", async () => {
    const { searchFarmacityApi } = await import("@/lib/farmacity-api");
    const { scrapeFarmacity } = await import("@/lib/farmacity-scraper");
    vi.mocked(searchFarmacityApi).mockRejectedValue(new Error("timeout"));
    vi.mocked(scrapeFarmacity).mockResolvedValue([
      { chain: "Farmacity", branchName: "Amoxicilina 500mg", address: "", price: 4500, distanceKm: null, url: null, source: "farmacity" },
    ]);

    const result = await fetchPrices(["Amoxicilina"], LOCATION);
    expect(result[0].found).toBe(true);
    expect(result[0].allBranches[0].price).toBe(4500);
  });

  it("returns found: false when both sources fail", async () => {
    const { searchFarmacityApi } = await import("@/lib/farmacity-api");
    const { scrapeFarmacity } = await import("@/lib/farmacity-scraper");
    vi.mocked(searchFarmacityApi).mockRejectedValue(new Error("timeout"));
    vi.mocked(scrapeFarmacity).mockResolvedValue(null);

    const result = await fetchPrices(["UnknownDrug"], LOCATION);
    expect(result[0].found).toBe(false);
    expect(result[0].bestPerChain).toEqual([]);
  });

  it("processes multiple drugs", async () => {
    const { searchFarmacityApi } = await import("@/lib/farmacity-api");
    vi.mocked(searchFarmacityApi).mockResolvedValue([]);
    const { scrapeFarmacity } = await import("@/lib/farmacity-scraper");
    vi.mocked(scrapeFarmacity).mockResolvedValue(null);

    const result = await fetchPrices(["Drug1", "Drug2", "Drug3"], LOCATION);
    expect(result).toHaveLength(3);
  });

  it("uses cache on second call for same drug", async () => {
    const { searchFarmacityApi } = await import("@/lib/farmacity-api");
    vi.mocked(searchFarmacityApi).mockResolvedValue([
      { chain: "Farmacity", branchName: "Paracetamol 500mg", address: "", price: 2000, distanceKm: null, url: null, source: "farmacity" },
    ]);

    await fetchPrices(["Paracetamol"], LOCATION);
    vi.mocked(searchFarmacityApi).mockClear();

    await fetchPrices(["Paracetamol"], LOCATION);
    expect(searchFarmacityApi).not.toHaveBeenCalled();
  });
});
