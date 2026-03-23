import * as cheerio from "cheerio";
import type { PharmacyBranch } from "@/types/prescription";
import { parseArgPrice } from "@/lib/farmacity-scraper";

const SEARCH_URL = "https://www.alfabeta.net/precio/srv";
const PRODUCT_BASE = "https://www.alfabeta.net/precio/";
const SEARCH_TIMEOUT_MS = 5000;
const PAGES_TIMEOUT_MS = 8000;
const MAX_PRODUCTS = 5;

async function searchProductSlugs(drugName: string): Promise<string[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);

  try {
    const res = await fetch(SEARCH_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "Mozilla/5.0 (compatible; Recetario/1.0)",
      },
      body: new URLSearchParams({ patron: drugName, src: "prs", mde: "pat" }).toString(),
    });

    if (!res.ok) return [];

    const html = await res.text();
    const matches = html.match(/form name="pr\d+"[^>]*action="([^"]+\.html)"/g) ?? [];
    return matches
      .map((m) => m.match(/action="([^"]+\.html)"/)?.[1])
      .filter((s): s is string => s != null)
      .slice(0, MAX_PRODUCTS);
  } finally {
    clearTimeout(timer);
  }
}

function slugToName(slug: string): string {
  return slug
    .replace(".html", "")
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

async function fetchProductPrices(slug: string, signal: AbortSignal): Promise<PharmacyBranch[]> {
  const url = `${PRODUCT_BASE}${slug}`;

  const res = await fetch(url, {
    signal,
    headers: { "User-Agent": "Mozilla/5.0 (compatible; Recetario/1.0)" },
  });
  if (!res.ok) return [];

  const html = await res.text();
  const $ = cheerio.load(html);
  const productName = slugToName(slug);
  const branches: PharmacyBranch[] = [];

  // Price rows have 3 cells: presentation | $price | (date)
  $("tr").each((_, row) => {
    const cells = $("td", row).toArray();
    if (cells.length < 2) return;

    const presentation = $(cells[0]).text().trim();
    const priceText = $(cells[1]).text().trim();

    if (!priceText.startsWith("$")) return;
    if (!presentation || presentation.length > 60) return;

    const price = parseArgPrice(priceText);
    if (price === null || price <= 0) return;

    branches.push({
      chain: "Precio Sugerido",
      branchName: `${productName} — ${presentation}`,
      address: "",
      price,
      distanceKm: null,
      url,
      source: "alfabeta",
    });
  });

  return branches;
}

export async function searchAlfabeta(drugName: string): Promise<PharmacyBranch[]> {
  try {
    const slugs = await searchProductSlugs(drugName);
    if (slugs.length === 0) return [];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PAGES_TIMEOUT_MS);

    try {
      const results = await Promise.all(
        slugs.map((slug) => fetchProductPrices(slug, controller.signal))
      );
      return results.flat();
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    console.error("[alfabeta-scraper] Failed for", drugName, err);
    return [];
  }
}
