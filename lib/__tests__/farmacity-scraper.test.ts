import { describe, it, expect, vi, beforeEach } from "vitest";
import { scrapeFarmacity } from "@/lib/farmacity-scraper";

describe("scrapeFarmacity", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("extracts products from JSON-LD ItemList", async () => {
    const mockHtml = `
      <html><body>
        <script type="application/ld+json">
        {
          "@type": "ItemList",
          "itemListElement": [
            {
              "item": {
                "@type": "Product",
                "name": "Amoxicilina 500mg x 20",
                "url": "https://www.farmacity.com/amox",
                "offers": { "price": 4200, "priceCurrency": "ARS" }
              }
            },
            {
              "item": {
                "@type": "Product",
                "name": "Amoxicilina 875mg x 14",
                "url": "https://www.farmacity.com/amox-875",
                "offers": { "price": 6100, "priceCurrency": "ARS" }
              }
            }
          ]
        }
        </script>
      </body></html>
    `;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      text: async () => mockHtml,
    }));

    const branches = await scrapeFarmacity("amoxicilina");
    expect(branches).not.toBeNull();
    expect(branches).toHaveLength(2);
    expect(branches![0].price).toBe(4200);
    expect(branches![0].source).toBe("farmacity");
    expect(branches![0].chain).toBe("Farmacity");
    expect(branches![1].price).toBe(6100);
  });

  it("handles string prices with Argentine format", async () => {
    const mockHtml = `
      <html><body>
        <script type="application/ld+json">
        {
          "@type": "ItemList",
          "itemListElement": [
            {
              "item": {
                "@type": "Product",
                "name": "Ibuprofeno 400mg",
                "offers": { "price": "3.500,50", "priceCurrency": "ARS" }
              }
            }
          ]
        }
        </script>
      </body></html>
    `;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      text: async () => mockHtml,
    }));

    const branches = await scrapeFarmacity("ibuprofeno");
    expect(branches).not.toBeNull();
    expect(branches![0].price).toBe(3501);
  });

  it("returns null when no JSON-LD found", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      text: async () => "<html><body><p>Sin resultados</p></body></html>",
    }));
    const branches = await scrapeFarmacity("xyznonexistent");
    expect(branches).toBeNull();
  });

  it("returns null on network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network error")));
    const branches = await scrapeFarmacity("amoxicilina");
    expect(branches).toBeNull();
  });

  it("returns null on non-ok HTTP response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    const branches = await scrapeFarmacity("amoxicilina");
    expect(branches).toBeNull();
  });
});
