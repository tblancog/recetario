import { describe, it, expect, vi, beforeEach } from "vitest";
import { searchDrug, getPricesNearby } from "@/lib/precios-claros";

const BUENOS_AIRES = { lat: -34.6037, lng: -58.3816 };

describe("searchDrug", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("returns product IDs on success", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        productos: [
          { id: "7790040944538", nombre: "AMOXICILINA 500MG", presentacion: "Cápsulas x 20" },
        ],
      }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const ids = await searchDrug("amoxicilina");
    expect(ids).toEqual(["7790040944538"]);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("amoxicilina"),
      expect.any(Object)
    );
  });

  it("returns empty array when API returns no products", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ productos: [] }),
    }));
    const ids = await searchDrug("xyznonexistent");
    expect(ids).toEqual([]);
  });

  it("throws when fetch fails (non-ok response)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 503 }));
    await expect(searchDrug("amoxicilina")).rejects.toThrow();
  });
});

describe("getPricesNearby", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("maps API response to PharmacyBranch array", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        sucursales: [
          {
            sucursalNombre: "Farmacity Palermo",
            sucursalBanderaDescripcion: "Farmacity",
            direccion: "Av. Santa Fe 1234",
            localidad: "CABA",
            lat: -34.59,
            lng: -58.39,
            precio: 4200,
          },
        ],
      }),
    }));

    const branches = await getPricesNearby("7790040944538", BUENOS_AIRES);
    expect(branches).toHaveLength(1);
    expect(branches[0].price).toBe(4200);
    expect(branches[0].source).toBe("precios-claros");
    expect(branches[0].distanceKm).toBeGreaterThan(0);
  });

  it("returns empty array when no branches found", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ sucursales: [] }),
    }));
    const branches = await getPricesNearby("999", BUENOS_AIRES);
    expect(branches).toEqual([]);
  });
});
