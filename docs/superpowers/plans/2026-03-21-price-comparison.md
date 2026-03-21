# Price Comparison — Real Data Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace mock pharmacy prices with real data from Precios Claros (government API) + Farmacity scraping fallback, surfacing nearest branches using browser geolocation.

**Architecture:** The browser requests location permission via `LocationBanner`, passes lat/lng to `POST /api/prices`, which runs the hybrid orchestrator in `lib/scraper.ts` — Precios Claros first (2+3s budget), Farmacity Cheerio fallback if needed. Results are displayed per-drug with best-price highlight, branch address, distance, and an expand panel for all nearby branches.

**Tech Stack:** Next.js 16 App Router, TypeScript, Zod, Tailwind CSS, Cheerio (HTML scraping), Vitest (tests), pnpm

---

## Chunk 1: Foundation

### Task 1: Install dependencies + set up Vitest

**Files:**
- Create: `vitest.config.ts`
- Modify: `package.json` (add `test` script)

- [ ] **Step 1: Install cheerio and vitest**

```bash
pnpm add cheerio
pnpm add -D vitest @vitest/ui
```

Expected: both install without errors. `pnpm list cheerio` shows a version.

- [ ] **Step 2: Create `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./"),
    },
  },
});
```

- [ ] **Step 3: Add test script to `package.json`**

In the `"scripts"` object, add:
```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 4: Verify vitest runs**

```bash
pnpm test
```

Expected output: `No test files found, exiting with code 0` (no tests yet — that's fine).

- [ ] **Step 5: Commit**

```bash
git add vitest.config.ts package.json pnpm-lock.yaml
git commit -m "chore: add cheerio and vitest"
```

---

### Task 2: Update price types in `types/prescription.ts`

**Files:**
- Modify: `types/prescription.ts` (lines 64–113)

> **Breaking change:** `PharmacyPriceSchema`, `DrugPriceComparisonSchema`, `PriceResultSchema`, and `PriceRequestSchema` are all replaced. The `isMockData` field is removed — replaced by `source`.
>
> Before editing, grep for `isMockData` in the project to find all references:
> ```bash
> grep -r "isMockData" --include="*.ts" --include="*.tsx" .
> ```
> Expected hits: `lib/mock-prices.ts` (line 39) and `app/components/PriceComparison.tsx` (none currently — the component doesn't read it, but confirm).

- [ ] **Step 1: Write a failing type-check test**

Create `lib/__tests__/types.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import {
  PharmacyBranchSchema,
  DrugPriceComparisonSchema,
  PriceResultSchema,
  PriceRequestSchema,
} from "@/types/prescription";

describe("Price types", () => {
  it("PharmacyBranchSchema validates a valid branch", () => {
    const result = PharmacyBranchSchema.safeParse({
      chain: "Farmacity",
      branchName: "Farmacity Palermo",
      address: "Av. Santa Fe 1234, CABA",
      price: 4200,
      distanceKm: 1.2,
      url: "https://farmacity.com/p/1",
      source: "precios-claros",
    });
    expect(result.success).toBe(true);
  });

  it("PharmacyBranchSchema rejects isMockData (removed field)", () => {
    // isMockData must not exist on the new schema
    const result = PharmacyBranchSchema.safeParse({
      chain: "Farmacity",
      branchName: "x",
      address: "x",
      price: null,
      distanceKm: null,
      url: null,
      source: "mock",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).not.toHaveProperty("isMockData");
    }
  });

  it("DrugPriceComparisonSchema validates with found: false", () => {
    const result = DrugPriceComparisonSchema.safeParse({
      drugName: "Amoxicilina",
      bestPerChain: [],
      allBranches: [],
      queriedAt: new Date().toISOString(),
      locationUsed: "fallback-bsas",
      found: false,
    });
    expect(result.success).toBe(true);
  });

  it("PriceRequestSchema accepts lat/lng", () => {
    const result = PriceRequestSchema.safeParse({
      drugNames: ["Amoxicilina"],
      lat: -34.6037,
      lng: -58.3816,
    });
    expect(result.success).toBe(true);
  });

  it("PriceRequestSchema accepts missing lat/lng", () => {
    const result = PriceRequestSchema.safeParse({ drugNames: ["Ibuprofeno"] });
    expect(result.success).toBe(true);
  });
});
```

- [ ] **Step 2: Run test — expect failure**

```bash
pnpm test lib/__tests__/types.test.ts
```

Expected: FAIL — `PharmacyBranchSchema` not found.

- [ ] **Step 3: Replace the price section in `types/prescription.ts`**

Remove lines 64–113 (from `// --- Prices ---` through `export type PriceRequest`) and replace with:

```ts
// --- Prices ---

export const PharmacyNameSchema = z.enum(["Farmacity", "Dr. Ahorro", "Vivo Más"]);
export type PharmacyName = z.infer<typeof PharmacyNameSchema>;

export const PharmacyBranchSchema = z.object({
  chain: PharmacyNameSchema,
  branchName: z.string(),
  address: z.string(),
  price: z.number().nullable(),
  distanceKm: z.number().nullable(),
  url: z.string().nullable(),
  source: z.enum(["precios-claros", "scraper", "mock"]),
});
export type PharmacyBranch = z.infer<typeof PharmacyBranchSchema>;

export const DrugPriceComparisonSchema = z.object({
  drugName: z.string(),
  bestPerChain: z.array(PharmacyBranchSchema),
  allBranches: z.array(PharmacyBranchSchema),
  queriedAt: z.string(),
  locationUsed: z.enum(["gps", "fallback-bsas"]),
  found: z.boolean(),
});
export type DrugPriceComparison = z.infer<typeof DrugPriceComparisonSchema>;

export const PriceResultSchema = z.object({
  comparisons: z.array(DrugPriceComparisonSchema),
});
export type PriceResult = z.infer<typeof PriceResultSchema>;

// --- API Response Envelope ---

export const ApiSuccessSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({ success: z.literal(true), data: dataSchema });

export const ApiErrorSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

// --- Request Schemas (for API route validation) ---

export const InterpretRequestSchema = z.object({
  extraction: ExtractionResultSchema,
  context: PrescriptionContextSchema,
});
export type InterpretRequest = z.infer<typeof InterpretRequestSchema>;

export const PriceRequestSchema = z.object({
  drugNames: z.array(z.string()).min(1),
  lat: z.number().optional(),
  lng: z.number().optional(),
});
export type PriceRequest = z.infer<typeof PriceRequestSchema>;
```

- [ ] **Step 4: Run test — expect pass**

```bash
pnpm test lib/__tests__/types.test.ts
```

Expected: all 5 tests PASS.

- [ ] **Step 5: Verify TypeScript compiles**

```bash
pnpm exec tsc --noEmit
```

Expected: errors in `lib/mock-prices.ts` (references old types) and `app/components/PriceComparison.tsx` (references `comparison.prices` and `pharmacyPrice.pharmacy` — old fields). Both will be fixed in later tasks. No other errors.

- [ ] **Step 6: Commit**

```bash
git add types/prescription.ts lib/__tests__/types.test.ts
git commit -m "feat: replace price types with branch-aware Zod schemas"
```

---

### Task 3: Update `lib/mock-prices.ts`

**Files:**
- Modify: `lib/mock-prices.ts`

- [ ] **Step 1: Write a failing test**

Create `lib/__tests__/mock-prices.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { generateMockPrices } from "@/lib/mock-prices";

describe("generateMockPrices", () => {
  it("returns one comparison per drug name", () => {
    const result = generateMockPrices(["Amoxicilina", "Ibuprofeno"], "fallback-bsas");
    expect(result).toHaveLength(2);
    expect(result[0].drugName).toBe("Amoxicilina");
  });

  it("each comparison has found: true and at least one branch per chain", () => {
    const [comp] = generateMockPrices(["Ibuprofeno"], "gps");
    expect(comp.found).toBe(true);
    expect(comp.bestPerChain).toHaveLength(3); // one per chain
    expect(comp.allBranches.length).toBeGreaterThan(0);
  });

  it("all branches have source: mock", () => {
    const [comp] = generateMockPrices(["Loratadina"], "fallback-bsas");
    for (const b of comp.allBranches) {
      expect(b.source).toBe("mock");
    }
  });

  it("passes through locationUsed", () => {
    const [comp] = generateMockPrices(["Test"], "gps");
    expect(comp.locationUsed).toBe("gps");
  });

  it("bestPerChain is sorted cheapest first", () => {
    const [comp] = generateMockPrices(["Aspirina"], "fallback-bsas");
    const prices = comp.bestPerChain.map((b) => b.price ?? Infinity);
    for (let i = 1; i < prices.length; i++) {
      expect(prices[i]).toBeGreaterThanOrEqual(prices[i - 1]);
    }
  });

  it("allBranches is sorted by distanceKm ascending", () => {
    const [comp] = generateMockPrices(["Aspirina"], "fallback-bsas");
    const distances = comp.allBranches.map((b) => b.distanceKm ?? Infinity);
    for (let i = 1; i < distances.length; i++) {
      expect(distances[i]).toBeGreaterThanOrEqual(distances[i - 1]);
    }
  });
});
```

- [ ] **Step 2: Run test — expect failure**

```bash
pnpm test lib/__tests__/mock-prices.test.ts
```

Expected: FAIL — `generateMockPrices` signature mismatch.

- [ ] **Step 3: Rewrite `lib/mock-prices.ts`**

```ts
import type {
  DrugPriceComparison,
  PharmacyBranch,
  PharmacyName,
} from "@/types/prescription";

const CHAINS: PharmacyName[] = ["Farmacity", "Dr. Ahorro", "Vivo Más"];

const MOCK_BRANCHES: Record<PharmacyName, { branchName: string; address: string }[]> = {
  Farmacity: [
    { branchName: "Farmacity Palermo", address: "Av. Santa Fe 1234, CABA" },
    { branchName: "Farmacity Centro", address: "Av. Corrientes 456, CABA" },
  ],
  "Dr. Ahorro": [
    { branchName: "Dr. Ahorro Recoleta", address: "Av. Pueyrredón 800, CABA" },
    { branchName: "Dr. Ahorro Belgrano", address: "Av. Cabildo 1200, CABA" },
  ],
  "Vivo Más": [
    { branchName: "Vivo Más Almagro", address: "Av. Rivadavia 2200, CABA" },
    { branchName: "Vivo Más Flores", address: "Av. Rivadavia 5600, CABA" },
  ],
};

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash);
}

function mockPrice(seed: string): number {
  const hash = hashString(seed);
  return 1500 + (hash % 13501); // $1,500 – $15,000 ARS
}

export function generateMockPrices(
  drugNames: string[],
  locationUsed: "gps" | "fallback-bsas"
): DrugPriceComparison[] {
  const now = new Date().toISOString();

  return drugNames.map((drugName) => {
    const allBranches: PharmacyBranch[] = CHAINS.flatMap((chain) =>
      MOCK_BRANCHES[chain].map((branch, idx) => ({
        chain,
        branchName: branch.branchName,
        address: branch.address,
        price: mockPrice(`${drugName}-${chain}-${idx}`),
        distanceKm: 1.0 + hashString(`${drugName}-${chain}-${idx}-dist`) % 50 / 10,
        url: null,
        source: "mock" as const,
      }))
    );

    // Sort allBranches by distanceKm (nulls last — mock data always has distances)
    allBranches.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));

    // bestPerChain: cheapest branch per chain, sorted cheapest first
    const bestPerChain: PharmacyBranch[] = CHAINS.map((chain) => {
      const chainBranches = allBranches.filter((b) => b.chain === chain);
      return chainBranches.reduce((best, b) =>
        (b.price ?? Infinity) < (best.price ?? Infinity) ? b : best
      );
    }).sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));

    return {
      drugName,
      bestPerChain,
      allBranches,
      queriedAt: now,
      locationUsed,
      found: true,
    };
  });
}
```

- [ ] **Step 4: Run test — expect pass**

```bash
pnpm test lib/__tests__/mock-prices.test.ts
```

Expected: all 5 tests PASS.

- [ ] **Step 5: Verify TypeScript compiles**

```bash
pnpm exec tsc --noEmit
```

Expected: error in `app/api/prices/route.ts` (still calls old signature). No other new errors.

- [ ] **Step 6: Commit**

```bash
git add lib/mock-prices.ts lib/__tests__/mock-prices.test.ts
git commit -m "feat: update mock prices to branch-aware shape"
```

---

### Task 4: Update `app/api/prices/route.ts`

**Files:**
- Modify: `app/api/prices/route.ts`

- [ ] **Step 1: Update the route**

Replace the entire file:

```ts
import { NextRequest } from "next/server";
import { successResponse, errorResponse } from "@/lib/api-response";
import { generateMockPrices } from "@/lib/mock-prices";
import { PriceRequestSchema } from "@/types/prescription";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const parseResult = PriceRequestSchema.safeParse(body);
    if (!parseResult.success) {
      return errorResponse(
        "INVALID_INPUT",
        "Se requiere un array de nombres de medicamentos.",
        400
      );
    }

    const { drugNames, lat, lng } = parseResult.data;
    const locationUsed =
      lat !== undefined && lng !== undefined ? "gps" : "fallback-bsas";

    // TODO(chunk-2): replace with real scraper once lib/scraper.ts is implemented
    const comparisons = generateMockPrices(drugNames, locationUsed);

    return successResponse({ comparisons });
  } catch (error) {
    console.error("Prices API error:", error);
    return errorResponse(
      "INTERNAL_ERROR",
      "Error al obtener los precios.",
      500
    );
  }
}
```

> Note: The `TODO` comment is intentional — it marks the exact line to update in Chunk 2, Task 7.

- [ ] **Step 2: Verify TypeScript**

```bash
pnpm exec tsc --noEmit
```

Expected: errors in `app/components/PriceComparison.tsx` (old field references — fixed in Task 10). No errors introduced by this file.

- [ ] **Step 3: Run all tests**

```bash
pnpm test
```

Expected: all tests pass.

- [ ] **Step 4: Smoke-test the dev server**

```bash
pnpm dev
```

Open the app, upload a prescription, verify prices still appear (mock data, correct new shape). Look for no console errors. Stop the server.

- [ ] **Step 5: Commit**

```bash
git add app/api/prices/route.ts
git commit -m "feat: route accepts lat/lng, wires locationUsed through mock"
```

---

## Chunk 2: Backend Data Layer

### Task 5: Create `lib/precios-claros.ts`

**Files:**
- Create: `lib/precios-claros.ts`
- Create: `lib/__tests__/precios-claros.test.ts`

> **Precios Claros API (SEPA)**
>
> Base URL: `https://d3e6htiiul5ek9.cloudfront.net`
>
> **Endpoint 1 — product text search:**
> `GET /prod/productos?string={drugName}&limit=10`
> Response shape: `{ productos: [{ id: string, nombre: string, presentacion: string }] }`
>
> **Endpoint 2 — prices by product ID + location:**
> `GET /prod/sucursales-productos?string={productId}&lat={lat}&lng={lng}&limit=50&offset=0`
> Response shape: `{ sucursales: [{ sucursalNombre: string, sucursalBanderaDescripcion: string, direccion: string, localidad: string, lat: number, lng: number, precio: number }] }`
>
- [ ] **Step 0: Verify Precios Claros endpoints are live**

```bash
curl -s "https://d3e6htiiul5ek9.cloudfront.net/prod/productos?string=amoxicilina&limit=3" | head -c 300
```

Expected: JSON response with a `productos` array. If you get a 404 or HTML redirect, check `https://api.preciosclaros.gob.ar` for the current base URL and update the `BASE_URL` constant in the implementation accordingly before proceeding.

- [ ] **Step 1: Write failing tests**

Create `lib/__tests__/precios-claros.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test — expect failure**

```bash
pnpm test lib/__tests__/precios-claros.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Create `lib/precios-claros.ts`**

```ts
import type { PharmacyBranch, PharmacyName } from "@/types/prescription";

const BASE_URL = "https://d3e6htiiul5ek9.cloudfront.net";
const TIMEOUT_MS = 2000;

// Maps Precios Claros banner names to our PharmacyName enum.
// Add more as needed — the API uses the banner's full name.
const BANNER_MAP: Record<string, PharmacyName> = {
  Farmacity: "Farmacity",
  "Dr. Ahorro": "Dr. Ahorro",
  "Vivo Más": "Vivo Más",
};

function haversineKm(
  lat1: number, lng1: number,
  lat2: number, lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Precios Claros HTTP ${res.status}`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/** Step 1: resolve drug name → product IDs. Returns [] if none found. */
export async function searchDrug(drugName: string): Promise<string[]> {
  const url = `${BASE_URL}/prod/productos?string=${encodeURIComponent(drugName)}&limit=10`;
  const res = await fetchWithTimeout(url, TIMEOUT_MS);
  const data = (await res.json()) as { productos?: { id: string }[] };
  return (data.productos ?? []).map((p) => p.id);
}

/** Step 2: for a product ID + location, get nearby pharmacy branches with prices. */
export async function getPricesNearby(
  productId: string,
  location: { lat: number; lng: number }
): Promise<PharmacyBranch[]> {
  const url =
    `${BASE_URL}/prod/sucursales-productos?string=${encodeURIComponent(productId)}` +
    `&lat=${location.lat}&lng=${location.lng}&limit=50&offset=0`;
  const res = await fetchWithTimeout(url, 3000);
  const data = (await res.json()) as {
    sucursales?: {
      sucursalNombre: string;
      sucursalBanderaDescripcion: string;
      direccion: string;
      localidad: string;
      lat: number;
      lng: number;
      precio: number;
    }[];
  };

  return (data.sucursales ?? [])
    .filter((s) => BANNER_MAP[s.sucursalBanderaDescripcion] !== undefined)
    .map((s) => ({
      chain: BANNER_MAP[s.sucursalBanderaDescripcion],
      branchName: s.sucursalNombre,
      address: `${s.direccion}, ${s.localidad}`,
      price: s.precio,
      distanceKm:
        Math.round(
          haversineKm(location.lat, location.lng, s.lat, s.lng) * 10
        ) / 10,
      url: null,
      source: "precios-claros" as const,
    }));
}
```

- [ ] **Step 4: Run test — expect pass**

```bash
pnpm test lib/__tests__/precios-claros.test.ts
```

Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/precios-claros.ts lib/__tests__/precios-claros.test.ts
git commit -m "feat: add Precios Claros API client"
```

---

### Task 6: Create `lib/farmacity-scraper.ts`

**Files:**
- Create: `lib/farmacity-scraper.ts`
- Create: `lib/__tests__/farmacity-scraper.test.ts`

> Farmacity search URL: `https://www.farmacity.com/catalogsearch/result/?q={drugName}`
>
> The page renders product cards. Key selectors to try (verify in browser devtools if they change):
> - Product name: `.product-item-info .product-item-name`
> - Price: `.price-box .price`
> - Product link: `.product-item-info a.product-item-link`
>
- [ ] **Step 0: Verify Farmacity page is server-rendered (not SPA)**

```bash
curl -s "https://www.farmacity.com/catalogsearch/result/?q=amoxicilina" | grep -c "product-item-info"
```

Expected: a number > 0. If 0, the page is JS-rendered (Cheerio won't work). In that case, use their catalog API instead (returns JSON — no HTML parsing):
```
GET https://www.farmacity.com/api/catalog_system/pub/products/search?fq=ft:amoxicilina&_from=0&_to=2
```
Update the scraper accordingly — replace the HTML parse with a `res.json()` call and adjust the selector logic to read from the JSON response.

- [ ] **Step 1: Write failing tests**

Create `lib/__tests__/farmacity-scraper.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test — expect failure**

```bash
pnpm test lib/__tests__/farmacity-scraper.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Create `lib/farmacity-scraper.ts`**

```ts
import * as cheerio from "cheerio";
import type { PharmacyBranch } from "@/types/prescription";

const SEARCH_URL = "https://www.farmacity.com/catalogsearch/result/?q=";
const TIMEOUT_MS = 4000;

/** Parse ARS price string "$4.200,00" → 4200 */
function parseArgPrice(raw: string): number | null {
  const cleaned = raw.replace(/\./g, "").replace(",", ".").replace(/[^0-9.]/g, "");
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : Math.round(n);
}

/**
 * Scrape Farmacity search page for the first matching product price.
 * Returns null if no result found or on any network/parse error.
 */
export async function scrapeFarmacity(
  drugName: string
): Promise<PharmacyBranch | null> {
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

    return {
      chain: "Farmacity",
      branchName: "Farmacity (web)",
      address: "",
      price,
      distanceKm: null,
      url,
      source: "scraper",
    };
  } catch {
    return null;
  }
}
```

- [ ] **Step 4: Run test — expect pass**

```bash
pnpm test lib/__tests__/farmacity-scraper.test.ts
```

Expected: all 3 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/farmacity-scraper.ts lib/__tests__/farmacity-scraper.test.ts
git commit -m "feat: add Farmacity Cheerio scraper (fallback)"
```

---

### Task 7: Create hybrid orchestrator in `lib/scraper.ts` + wire into route

**Files:**
- Create: `lib/scraper.ts`
- Create: `lib/__tests__/scraper.test.ts`
- Modify: `app/api/prices/route.ts`

- [ ] **Step 1: Write failing tests**

Create `lib/__tests__/scraper.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fetchPrices } from "@/lib/scraper";

const LOCATION = { lat: -34.6037, lng: -58.3816, locationUsed: "fallback-bsas" as const };

describe("fetchPrices", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("uses Precios Claros when it returns results", async () => {
    vi.mock("@/lib/precios-claros", () => ({
      searchDrug: vi.fn().mockResolvedValue(["ean123"]),
      getPricesNearby: vi.fn().mockResolvedValue([
        {
          chain: "Farmacity", branchName: "Farmacity X", address: "Calle 1",
          price: 3000, distanceKm: 1.5, url: null, source: "precios-claros",
        },
      ]),
    }));
    vi.mock("@/lib/farmacity-scraper", () => ({
      scrapeFarmacity: vi.fn().mockResolvedValue(null),
    }));

    const result = await fetchPrices(["Amoxicilina"], LOCATION);
    expect(result[0].found).toBe(true);
    expect(result[0].allBranches[0].source).toBe("precios-claros");
  });

  it("falls back to Farmacity scraper when Precios Claros returns no EANs", async () => {
    vi.mock("@/lib/precios-claros", () => ({
      searchDrug: vi.fn().mockResolvedValue([]),
      getPricesNearby: vi.fn(),
    }));
    vi.mock("@/lib/farmacity-scraper", () => ({
      scrapeFarmacity: vi.fn().mockResolvedValue({
        chain: "Farmacity", branchName: "Farmacity (web)", address: "",
        price: 4500, distanceKm: null, url: "https://farmacity.com/p/1", source: "scraper",
      }),
    }));

    const result = await fetchPrices(["Ibuprofeno"], LOCATION);
    expect(result[0].found).toBe(true);
    expect(result[0].allBranches[0].source).toBe("scraper");
  });

  it("returns found: false when both sources fail", async () => {
    vi.mock("@/lib/precios-claros", () => ({
      searchDrug: vi.fn().mockRejectedValue(new Error("timeout")),
      getPricesNearby: vi.fn(),
    }));
    vi.mock("@/lib/farmacity-scraper", () => ({
      scrapeFarmacity: vi.fn().mockResolvedValue(null),
    }));

    const result = await fetchPrices(["UnknownDrug"], LOCATION);
    expect(result[0].found).toBe(false);
    expect(result[0].bestPerChain).toEqual([]);
  });

  it("processes multiple drugs in parallel", async () => {
    const searchDrug = vi.fn().mockResolvedValue([]);
    const scrapeFarmacity = vi.fn().mockResolvedValue(null);
    vi.mock("@/lib/precios-claros", () => ({ searchDrug, getPricesNearby: vi.fn() }));
    vi.mock("@/lib/farmacity-scraper", () => ({ scrapeFarmacity }));

    const result = await fetchPrices(["Drug1", "Drug2", "Drug3"], LOCATION);
    expect(result).toHaveLength(3);
  });
});
```

- [ ] **Step 2: Run test — expect failure**

```bash
pnpm test lib/__tests__/scraper.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Create `lib/scraper.ts`**

```ts
import { searchDrug, getPricesNearby } from "@/lib/precios-claros";
import { scrapeFarmacity } from "@/lib/farmacity-scraper";
import type { DrugPriceComparison, PharmacyBranch } from "@/types/prescription";

interface Location {
  lat: number;
  lng: number;
  locationUsed: "gps" | "fallback-bsas";
}

async function fetchOneDrug(
  drugName: string,
  location: Location
): Promise<DrugPriceComparison> {
  const now = new Date().toISOString();
  let allBranches: PharmacyBranch[] = [];

  try {
    const eans = await searchDrug(drugName);

    if (eans.length > 0) {
      // Run all EAN lookups in parallel; collect all branches
      const results = await Promise.allSettled(
        eans.map((ean) => getPricesNearby(ean, { lat: location.lat, lng: location.lng }))
      );
      allBranches = results
        .filter((r): r is PromiseFulfilledResult<PharmacyBranch[]> => r.status === "fulfilled")
        .flatMap((r) => r.value);
    }
  } catch {
    // Precios Claros unavailable — fall through to scraper
  }

  // Deduplicate: multiple EAN lookups can return the same physical branch
  // (same chain + branchName). Keep the entry with the lowest price.
  const seen = new Map<string, PharmacyBranch>();
  for (const b of allBranches) {
    const key = `${b.chain}::${b.branchName}`;
    const existing = seen.get(key);
    if (!existing || (b.price ?? Infinity) < (existing.price ?? Infinity)) {
      seen.set(key, b);
    }
  }
  allBranches = [...seen.values()];

  // Fallback: scrape Farmacity if no results yet
  if (allBranches.length === 0) {
    const scraped = await scrapeFarmacity(drugName);
    if (scraped) allBranches.push(scraped);
  }

  if (allBranches.length === 0) {
    return {
      drugName,
      bestPerChain: [],
      allBranches: [],
      queriedAt: now,
      locationUsed: location.locationUsed,
      found: false,
    };
  }

  // Sort allBranches by distanceKm (nulls last)
  allBranches.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));

  // bestPerChain: cheapest branch per chain, sorted cheapest first
  const chains = [...new Set(allBranches.map((b) => b.chain))];
  const bestPerChain = chains
    .map((chain) => {
      const chainBranches = allBranches.filter((b) => b.chain === chain);
      return chainBranches.reduce((best, b) =>
        (b.price ?? Infinity) < (best.price ?? Infinity) ? b : best
      );
    })
    .sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));

  return {
    drugName,
    bestPerChain,
    allBranches,
    queriedAt: now,
    locationUsed: location.locationUsed,
    found: true,
  };
}

/** Fetch prices for multiple drugs in parallel. Always returns one entry per drug. */
export async function fetchPrices(
  drugNames: string[],
  location: Location
): Promise<DrugPriceComparison[]> {
  return Promise.all(drugNames.map((name) => fetchOneDrug(name, location)));
}
```

- [ ] **Step 4: Run test — expect pass**

```bash
pnpm test lib/__tests__/scraper.test.ts
```

Expected: all 4 tests PASS.

- [ ] **Step 5: Wire the real scraper into `app/api/prices/route.ts`**

Replace the mock-prices import and call (remove the `TODO` line):

```ts
import { NextRequest } from "next/server";
import { successResponse, errorResponse } from "@/lib/api-response";
import { fetchPrices } from "@/lib/scraper";
import { PriceRequestSchema } from "@/types/prescription";

const BUENOS_AIRES = { lat: -34.6037, lng: -58.3816 };

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const parseResult = PriceRequestSchema.safeParse(body);
    if (!parseResult.success) {
      return errorResponse(
        "INVALID_INPUT",
        "Se requiere un array de nombres de medicamentos.",
        400
      );
    }

    const { drugNames, lat, lng } = parseResult.data;
    const hasLocation = lat !== undefined && lng !== undefined;
    const location = {
      lat: hasLocation ? lat! : BUENOS_AIRES.lat,
      lng: hasLocation ? lng! : BUENOS_AIRES.lng,
      locationUsed: (hasLocation ? "gps" : "fallback-bsas") as "gps" | "fallback-bsas",
    };

    const comparisons = await fetchPrices(drugNames, location);
    return successResponse({ comparisons });
  } catch (error) {
    console.error("Prices API error:", error);
    return errorResponse(
      "INTERNAL_ERROR",
      "Error al obtener los precios.",
      500
    );
  }
}
```

- [ ] **Step 6: Run all tests**

```bash
pnpm test
```

Expected: all tests pass.

- [ ] **Step 7: Commit**

```bash
git add lib/scraper.ts lib/__tests__/scraper.test.ts app/api/prices/route.ts
git commit -m "feat: hybrid price orchestrator — Precios Claros + Farmacity fallback"
```

---

## Chunk 3: Frontend

### Task 8: Create `app/components/LocationBanner.tsx`

**Files:**
- Create: `app/components/LocationBanner.tsx`

- [ ] **Step 1: Create the component**

```tsx
"use client";

import { useRef, useState } from "react";

interface LocationBannerProps {
  onResolved: (coords: { lat: number; lng: number } | null) => void;
}

export function LocationBanner({ onResolved }: LocationBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  // cancelled ref ensures the geolocation callback is a no-op after user declines
  const cancelled = useRef(false);

  if (dismissed) return null;

  const handlePermit = () => {
    setDismissed(true);
    if (!navigator.geolocation) {
      onResolved(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (cancelled.current) return;
        onResolved({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        if (cancelled.current) return;
        onResolved(null); // browser denied or error → caller uses BA fallback
      }
    );
  };

  const handleDecline = () => {
    cancelled.current = true; // no-op any in-flight geolocation callback
    setDismissed(true);
    onResolved(null);
  };

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-blue-800 bg-blue-950/40 px-4 py-3 text-sm">
      <span className="text-blue-300">
        📍 ¿Podemos usar tu ubicación para mostrarte las farmacias más cercanas?
      </span>
      <div className="flex shrink-0 gap-3">
        <button
          onClick={handlePermit}
          className="rounded bg-blue-600 px-3 py-1 text-white hover:bg-blue-500"
        >
          Permitir
        </button>
        <button
          onClick={handleDecline}
          className="text-gray-500 hover:text-gray-300"
        >
          No gracias
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript**

```bash
pnpm exec tsc --noEmit
```

Expected: errors in `app/components/PriceComparison.tsx` (old field references — fixed in Task 10). No errors introduced by this file.

- [ ] **Step 3: Commit**

```bash
git add app/components/LocationBanner.tsx
git commit -m "feat: add LocationBanner component for geolocation prompt"
```

---

### Task 9: Create `app/components/PriceComparisonCard.tsx`

**Files:**
- Create: `app/components/PriceComparisonCard.tsx`

- [ ] **Step 1: Create the component**

```tsx
"use client";

import { useState } from "react";
import type { DrugPriceComparison, PharmacyBranch } from "@/types/prescription";

function formatPrice(price: number | null): string {
  if (price === null) return "—";
  return price.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
  });
}

function BranchRow({
  branch,
  isBest,
}: {
  branch: PharmacyBranch;
  isBest: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between rounded-lg px-3 py-2 ${
        isBest
          ? "border border-green-800 bg-green-950/40"
          : "border border-transparent"
      }`}
    >
      <div className="min-w-0">
        {isBest && (
          <div className="mb-0.5 text-xs font-semibold text-green-400">
            🏆 MEJOR PRECIO
          </div>
        )}
        <div className={`font-medium ${isBest ? "text-gray-100" : "text-gray-400"}`}>
          {branch.branchName}
        </div>
        {branch.address && (
          <div className="truncate text-xs text-gray-500">
            {branch.address}
            {branch.distanceKm !== null && ` · ${branch.distanceKm} km`}
          </div>
        )}
        {branch.source === "scraper" && (
          <span className="mt-0.5 inline-block rounded bg-amber-900/50 px-1.5 py-0.5 text-xs text-amber-400">
            Precio web — sin dirección
          </span>
        )}
      </div>
      <div
        className={`ml-4 shrink-0 text-lg font-bold ${
          isBest ? "text-green-400" : "text-gray-400"
        }`}
      >
        {formatPrice(branch.price)}
      </div>
    </div>
  );
}

export function PriceComparisonCard({ comparison }: { comparison: DrugPriceComparison }) {
  const [expanded, setExpanded] = useState(false);

  const locationLabel =
    comparison.locationUsed === "gps" ? "usando tu ubicación" : "Buenos Aires";

  if (!comparison.found) {
    return (
      <div className="rounded-lg bg-gray-900 p-4">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold">{comparison.drugName}</h4>
          <span className="text-sm text-gray-500">No encontrado</span>
        </div>
        <p className="mt-2 text-sm text-gray-600">
          No se encontraron precios en este momento.
        </p>
      </div>
    );
  }

  const hiddenCount = comparison.allBranches.length - comparison.bestPerChain.length;

  return (
    <div className="rounded-lg bg-gray-900 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="font-semibold">{comparison.drugName}</h4>
        <span className="text-xs text-gray-500">📍 {locationLabel}</span>
      </div>

      <div className="space-y-1.5">
        {comparison.bestPerChain.map((branch, i) => (
          <BranchRow key={`${branch.chain}-${branch.branchName}`} branch={branch} isBest={i === 0} />
        ))}
      </div>

      {expanded && (
        <div className="mt-3 space-y-1 border-t border-gray-800 pt-3">
          <p className="mb-2 text-xs text-gray-500">Todas las sucursales cercanas</p>
          {comparison.allBranches
            .filter(
              (b) =>
                !comparison.bestPerChain.some(
                  (best) => best.branchName === b.branchName && best.chain === b.chain
                )
            )
            .map((branch) => (
              <BranchRow
                key={`${branch.chain}-${branch.branchName}-${branch.distanceKm}`}
                branch={branch}
                isBest={false}
              />
            ))}
        </div>
      )}

      {hiddenCount > 0 && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 w-full text-center text-xs text-blue-400 hover:text-blue-300"
        >
          {expanded
            ? "▲ Ocultar sucursales"
            : `▼ Ver ${hiddenCount} sucursal${hiddenCount !== 1 ? "es" : ""} más`}
        </button>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript**

```bash
pnpm exec tsc --noEmit
```

Expected: errors in `app/components/PriceComparison.tsx` (old field references — fixed in Task 10). No errors introduced by this file.

- [ ] **Step 3: Commit**

```bash
git add app/components/PriceComparisonCard.tsx
git commit -m "feat: add PriceComparisonCard with best-price highlight and expand panel"
```

---

### Task 10: Update `app/components/PriceComparison.tsx`

**Files:**
- Modify: `app/components/PriceComparison.tsx`

- [ ] **Step 1: Replace the file**

```tsx
import type { PriceResult } from "@/types/prescription";
import { PriceComparisonCard } from "./PriceComparisonCard";

export function PriceComparison({ data }: { data: PriceResult }) {
  const timestamp = data.comparisons[0]?.queriedAt
    ? new Date(data.comparisons[0].queriedAt).toLocaleString("es-AR")
    : "—";

  return (
    <div className="space-y-4">
      <h3 className="text-sm text-gray-400">Comparación de precios</h3>

      {data.comparisons.map((comparison) => (
        <PriceComparisonCard key={comparison.drugName} comparison={comparison} />
      ))}

      <div className="rounded-lg border border-amber-700 bg-amber-900/30 p-3 text-xs text-amber-400">
        Los precios pueden variar. Consultá con la farmacia antes de ir. Consultado:{" "}
        {timestamp}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript**

```bash
pnpm exec tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add app/components/PriceComparison.tsx
git commit -m "feat: update PriceComparison to render per-drug cards"
```

---

### Task 11: Update `app/page.tsx` — location state + LocationBanner

**Files:**
- Modify: `app/page.tsx`

- [ ] **Step 1: Add location state and update `callPrices`**

In `app/page.tsx`, make these targeted changes:

**a) Add the import for `LocationBanner`** (with other component imports):

```ts
import { LocationBanner } from "./components/LocationBanner";
```

**b) Add a location state type** after the `PriceState` type definition:

```ts
type LocationState =
  | { status: "pending" }
  | { status: "resolved"; coords: { lat: number; lng: number } | null };
```

**c) Update `callPrices` signature** to accept optional coords:

```ts
async function callPrices(
  drugNames: string[],
  coords: { lat: number; lng: number } | null
) {
  const res = await fetch("/api/prices", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      drugNames,
      ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
    }),
  });
  const json = await res.json();
  if (!json.success) throw new Error(json.error?.message ?? "Error de precios");
  return json.data as PriceResult;
}
```

**d) Add `locationState` alongside the existing `priceState`** in the `Home` component:

```ts
const [locationState, setLocationState] = useState<LocationState>({ status: "pending" });
const [pendingDrugNames, setPendingDrugNames] = useState<string[]>([]);
```

Add `useState` to the React import at the top:
```ts
import { useReducer, useState } from "react";
```

**e) Update `handleSubmit`** — instead of calling `callPrices` immediately, store the drug names and wait for location:

Replace the price-fetching block inside `handleSubmit` (the `if (drugNames.length > 0)` block) with:

```ts
if (drugNames.length > 0) {
  setPendingDrugNames(drugNames);
  setLocationState({ status: "pending" });
  // prices will be fetched once LocationBanner resolves location
}
```

**f) Add a `handleLocationResolved` callback**:

```ts
const handleLocationResolved = (coords: { lat: number; lng: number } | null) => {
  setLocationState({ status: "resolved", coords });
  if (pendingDrugNames.length > 0) {
    priceDispatch({ type: "START_PRICES" });
    callPrices(pendingDrugNames, coords)
      .then((data) => priceDispatch({ type: "PRICES_SUCCESS", data }))
      .catch(() => priceDispatch({ type: "PRICES_ERROR" }));
  }
};
```

**g) Update `handleReset`** to also reset location state:

```ts
const handleReset = () => {
  // ... existing logic ...
  setLocationState({ status: "pending" });
  setPendingDrugNames([]);
};
```

**h) Render `LocationBanner`** inside the `{state.phase === "extracted" && ...}` block, just before the prices section:

```tsx
{/* Location Banner — shown while prices haven't been fetched yet */}
{locationState.status === "pending" && pendingDrugNames.length > 0 && (
  <LocationBanner onResolved={handleLocationResolved} />
)}

{/* Prices */}
{priceState.status === "loading" && (
  <div className="text-sm text-gray-500 animate-pulse">
    Buscando precios...
  </div>
)}
{priceState.status === "loaded" && (
  <PriceComparison data={priceState.data} />
)}
{priceState.status === "error" && (
  <p className="text-sm text-gray-500">
    No se pudieron obtener precios en este momento.
  </p>
)}
```

- [ ] **Step 2: Verify TypeScript**

```bash
pnpm exec tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 3: Run all tests**

```bash
pnpm test
```

Expected: all tests pass.

- [ ] **Step 4: Manual smoke test**

```bash
pnpm dev
```

1. Upload a prescription PDF
2. `LocationBanner` appears after extraction
3. Click **Permitir** → browser asks for location → grant → prices load with addresses
4. Upload again → click **No gracias** → prices load with "Buenos Aires" label
5. Expand a drug card → additional branches visible
6. No TypeScript or console errors

- [ ] **Step 5: Commit**

```bash
git add app/page.tsx
git commit -m "feat: wire LocationBanner and geolocation into price fetch flow"
```

---

## Final Verification Checklist

Run through the spec verification criteria before declaring done:

- [ ] Upload a prescription → extraction succeeds → `LocationBanner` appears
- [ ] Grant location → prices load with real addresses and distances
- [ ] Deny location → prices load with "Buenos Aires" label
- [ ] Expand a drug card → full branch list shown sorted by distance
- [ ] Precios Claros unreachable (disconnect network / block the domain) → Farmacity fallback fires → amber "Precio web — sin dirección" badge visible on the result card
- [ ] Drug not found anywhere → card shows "No encontrado" gracefully, no crash
- [ ] All copy is in Spanish; disclaimer visible; timestamp shown
- [ ] `pnpm test` → all green
- [ ] `pnpm exec tsc --noEmit` → 0 errors
- [ ] `pnpm build` → builds successfully (no Vercel deployment surprises)
