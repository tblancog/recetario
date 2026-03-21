import { describe, it, expect, vi, beforeEach } from "vitest";
import { scrapeFarmacity } from "@/lib/farmacity-scraper";

describe("scrapeFarmacity", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("parses a price from mocked HTML", async () => {
    const mockHtml = `
      <html><body>
        <div class="product-item-info">
          <a class="product-item-link" href="https://www.farmacity.com/amox">Amoxicilina 500mg x 20</a>
          <div class="price-box"><span class="price">$4.200,00</span></div>
        </div>
      </body></html>
    `;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      text: async () => mockHtml,
    }));

    const branch = await scrapeFarmacity("amoxicilina");
    expect(branch).not.toBeNull();
    expect(branch!.price).toBe(4200);
    expect(branch!.source).toBe("scraper");
    expect(branch!.chain).toBe("Farmacity");
  });

  it("returns null when no products found", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      text: async () => "<html><body><p>Sin resultados</p></body></html>",
    }));
    const branch = await scrapeFarmacity("xyznonexistent");
    expect(branch).toBeNull();
  });

  it("returns null on network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network error")));
    const branch = await scrapeFarmacity("amoxicilina");
    expect(branch).toBeNull();
  });
});
