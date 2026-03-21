import * as cheerio from "cheerio";
import type { PharmacyBranch } from "@/types/prescription";

const SEARCH_URL = "https://www.farmacity.com/catalogsearch/result/?q=";
const TIMEOUT_MS = 4000;

function parseArgPrice(raw: string): number | null {
  const cleaned = raw.replace(/\./g, "").replace(",", ".").replace(/[^0-9.]/g, "");
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : Math.round(n);
}

export async function scrapeFarmacity(drugName: string): Promise<PharmacyBranch | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let html: string;
    try {
      const res = await fetch(`${SEARCH_URL}${encodeURIComponent(drugName)}`, {
        signal: controller.signal,
        headers: { "User-Agent": "Mozilla/5.0 (compatible; Recetario/1.0)" },
      });
      if (!res.ok) return null;
      html = await res.text();
    } finally {
      clearTimeout(timer);
    }
    const $ = cheerio.load(html);
    const firstItem = $(".product-item-info").first();
    if (!firstItem.length) return null;
    const priceRaw = firstItem.find(".price").first().text().trim();
    const url = firstItem.find("a.product-item-link").attr("href") ?? null;
    const price = parseArgPrice(priceRaw);
    if (price === null) return null;
    return { chain: "Farmacity", branchName: "Farmacity (web)", address: "", price, distanceKm: null, url, source: "scraper" };
  } catch {
    return null;
  }
}
