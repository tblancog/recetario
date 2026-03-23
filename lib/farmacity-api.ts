import type { PharmacyBranch } from "@/types/prescription";

const SEARCH_URL =
  "https://www.farmacity.com/api/catalog_system/pub/products/search/";
const TIMEOUT_MS = 4000;

interface VtexSeller {
  commertialOffer: {
    Price: number;
    IsAvailable: boolean;
  };
}

interface VtexProduct {
  productName: string;
  link: string;
  items: {
    sellers: VtexSeller[];
  }[];
}

function extractPrice(product: VtexProduct): number | null {
  for (const item of product.items) {
    for (const seller of item.sellers) {
      if (
        seller.commertialOffer.IsAvailable &&
        seller.commertialOffer.Price > 0
      ) {
        return Math.round(seller.commertialOffer.Price);
      }
    }
  }
  return null;
}

export async function searchFarmacityApi(
  drugName: string,
): Promise<PharmacyBranch[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const url = `${SEARCH_URL}?ft=${encodeURIComponent(drugName)}&_from=0&_to=19`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; Recetario/1.0)" },
    });

    if (!res.ok) {
      throw new Error(`Farmacity API HTTP ${res.status}`);
    }

    const products = (await res.json()) as VtexProduct[];

    const branches: PharmacyBranch[] = [];
    for (const product of products) {
      const price = extractPrice(product);
      if (price === null) continue;

      const productUrl = product.link?.startsWith("http")
        ? product.link
        : product.link
          ? `https://www.farmacity.com${product.link}`
          : null;

      branches.push({
        chain: "Farmacity",
        branchName: product.productName,
        address: "",
        price,
        distanceKm: null,
        url: productUrl,
        source: "farmacity",
      });
    }

    branches.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    return branches;
  } finally {
    clearTimeout(timer);
  }
}
