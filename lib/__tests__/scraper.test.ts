import { describe, it, expect, vi, beforeEach } from "vitest";
import { fetchPrices } from "@/lib/scraper";

const LOCATION = { lat: -34.6037, lng: -58.3816, locationUsed: "fallback-bsas" as const };

vi.mock("@/lib/precios-claros", () => ({
  searchDrug: vi.fn(),
  getPricesNearby: vi.fn(),
}));
vi.mock("@/lib/farmacity-scraper", () => ({
  scrapeFarmacity: vi.fn(),
}));

describe("fetchPrices", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("uses Precios Claros when it returns results", async () => {
    const { searchDrug, getPricesNearby } = await import("@/lib/precios-claros");
    const { scrapeFarmacity } = await import("@/lib/farmacity-scraper");
    vi.mocked(searchDrug).mockResolvedValue(["ean123"]);
    vi.mocked(getPricesNearby).mockResolvedValue([
      { chain: "Farmacity", branchName: "Farmacity X", address: "Calle 1", price: 3000, distanceKm: 1.5, url: null, source: "precios-claros" },
    ]);
    vi.mocked(scrapeFarmacity).mockResolvedValue(null);

    const result = await fetchPrices(["Amoxicilina"], LOCATION);
    expect(result[0].found).toBe(true);
    expect(result[0].allBranches[0].source).toBe("precios-claros");
  });

  it("falls back to Farmacity when Precios Claros returns no EANs", async () => {
    const { searchDrug } = await import("@/lib/precios-claros");
    const { scrapeFarmacity } = await import("@/lib/farmacity-scraper");
    vi.mocked(searchDrug).mockResolvedValue([]);
    vi.mocked(scrapeFarmacity).mockResolvedValue(
      { chain: "Farmacity", branchName: "Farmacity (web)", address: "", price: 4500, distanceKm: null, url: null, source: "scraper" }
    );

    const result = await fetchPrices(["Ibuprofeno"], LOCATION);
    expect(result[0].found).toBe(true);
    expect(result[0].allBranches[0].source).toBe("scraper");
  });

  it("returns found: false when both sources fail", async () => {
    const { searchDrug } = await import("@/lib/precios-claros");
    const { scrapeFarmacity } = await import("@/lib/farmacity-scraper");
    vi.mocked(searchDrug).mockRejectedValue(new Error("timeout"));
    vi.mocked(scrapeFarmacity).mockResolvedValue(null);

    const result = await fetchPrices(["UnknownDrug"], LOCATION);
    expect(result[0].found).toBe(false);
    expect(result[0].bestPerChain).toEqual([]);
  });

  it("processes multiple drugs", async () => {
    const { searchDrug } = await import("@/lib/precios-claros");
    const { scrapeFarmacity } = await import("@/lib/farmacity-scraper");
    vi.mocked(searchDrug).mockResolvedValue([]);
    vi.mocked(scrapeFarmacity).mockResolvedValue(null);

    const result = await fetchPrices(["Drug1", "Drug2", "Drug3"], LOCATION);
    expect(result).toHaveLength(3);
  });
});
