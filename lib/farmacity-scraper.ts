import * as cheerio from "cheerio";
import type { PharmacyBranch } from "@/types/prescription";

const SEARCH_URL = "https://www.farmacity.com/buscar";
const TIMEOUT_MS = 4000;

export function parseArgPrice(raw: string): number | null {
  const cleaned = raw.replace(/\./g, "").replace(",", ".").replace(/[^0-9.]/g, "");
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : Math.round(n);
}

interface JsonLdListItem {
  "@type": string;
  name?: string;
  url?: string;
  offers?: {
    price?: number | string;
    priceCurrency?: string;
  };
}

interface JsonLdItemList {
  "@type": string;
  itemListElement?: { item?: JsonLdListItem }[];
}

export async function scrapeFarmacity(drugName: string): Promise<PharmacyBranch[] | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let html: string;
    try {
      const res = await fetch(`${SEARCH_URL}?q=${encodeURIComponent(drugName)}`, {
        signal: controller.signal,
        headers: { "User-Agent": "Mozilla/5.0 (compatible; Recetario/1.0)" },
      });
      if (!res.ok) return null;
      html = await res.text();
    } finally {
      clearTimeout(timer);
    }

    const $ = cheerio.load(html);
    const branches: PharmacyBranch[] = [];

    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const data = JSON.parse($(el).html() ?? "") as JsonLdItemList;
        if (data["@type"] !== "ItemList" || !data.itemListElement) return;

        for (const entry of data.itemListElement) {
          const item = entry.item;
          if (!item?.offers?.price) continue;

          const price = typeof item.offers.price === "number"
            ? Math.round(item.offers.price)
            : parseArgPrice(String(item.offers.price));

          if (price === null) continue;

          branches.push({
            chain: "Farmacity",
            branchName: item.name ?? drugName,
            address: "",
            price,
            distanceKm: null,
            url: item.url ?? null,
            source: "farmacity",
          });
        }
      } catch {
        // skip malformed JSON-LD blocks
      }
    });

    if (branches.length === 0) return null;

    branches.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    return branches;
  } catch (err) {
    console.error("[farmacity-scraper] Failed for", drugName, err);
    return null;
  }
}
