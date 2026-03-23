import { describe, it, expect, vi, beforeEach } from "vitest";
import { searchFarmacityApi } from "@/lib/farmacity-api";

describe("searchFarmacityApi", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("maps VTEX products to PharmacyBranch array sorted by price", async () => {
    const vtexResponse = [
      {
        productName: "Ibupirac 400 mg x 12 Cáps",
        link: "https://www.farmacity.com/ibupirac-400",
        items: [{
          sellers: [{
            commertialOffer: { Price: 5200, IsAvailable: true },
          }],
        }],
      },
      {
        productName: "Ibupirac 600 mg x 20 Comp",
        link: "https://www.farmacity.com/ibupirac-600",
        items: [{
          sellers: [{
            commertialOffer: { Price: 3100, IsAvailable: true },
          }],
        }],
      },
    ];

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => vtexResponse,
    }));

    const branches = await searchFarmacityApi("ibuprofeno");
    expect(branches).toHaveLength(2);
    expect(branches[0].price).toBe(3100);
    expect(branches[1].price).toBe(5200);
    expect(branches[0].chain).toBe("Farmacity");
    expect(branches[0].source).toBe("farmacity");
    expect(branches[0].url).toBe("https://www.farmacity.com/ibupirac-600");
  });

  it("skips products with no available offer", async () => {
    const vtexResponse = [
      {
        productName: "Unavailable Drug",
        link: "https://www.farmacity.com/unavailable",
        items: [{
          sellers: [{
            commertialOffer: { Price: 0, IsAvailable: false },
          }],
        }],
      },
    ];

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => vtexResponse,
    }));

    const branches = await searchFarmacityApi("unavailable");
    expect(branches).toHaveLength(0);
  });

  it("returns empty array for empty API response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    }));

    const branches = await searchFarmacityApi("xyznonexistent");
    expect(branches).toHaveLength(0);
  });

  it("throws on network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network error")));
    await expect(searchFarmacityApi("amoxicilina")).rejects.toThrow("Network error");
  });

  it("throws on non-ok HTTP response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
    }));
    await expect(searchFarmacityApi("amoxicilina")).rejects.toThrow("Farmacity API HTTP 500");
  });
});
