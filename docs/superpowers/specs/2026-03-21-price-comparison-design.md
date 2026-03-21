# Price Comparison Feature — Design Spec
**Date:** 2026-03-21
**Status:** Approved

---

## Problem

The current price comparison step returns deterministic mock data (`isMockData: true`). The feature needs real pharmacy prices, location-aware nearest-branch results, and physical addresses so patients can act on the information immediately.

## Goals

- Replace mock prices with real data from Argentine pharmacy sources
- Use browser geolocation to surface the nearest branches first
- Show cheapest price per chain with address, plus expandable full branch list
- Fall back to Buenos Aires coordinates when location is denied
- Never block prescription extraction — prices load asynchronously and independently

---

## Data Strategy: Hybrid (Precios Claros + Farmacity fallback)

**Primary:** Argentina's government-mandated pricing program (SEPA / Precios Claros).
- Legal, public API at `preciosclaros.gob.ar`
- Includes branch addresses and geolocation
- Two-step query: text search (drug name → EAN codes) → price/branch lookup by EAN + location
- Data may lag 24–48h behind shelf prices (acceptable; shown with timestamp)

**Fallback (per drug):** Triggered in any of these conditions:
1. Precios Claros text search returns zero EAN matches for the drug name
2. Precios Claros price/branch lookup returns zero results for all matched EANs
3. Any Precios Claros request throws or times out (see timeout budget below)

Fallback action: scrape Farmacity search page with Cheerio. Returns price + product URL but no branch address (`distanceKm: null`, `address: ""`). `source: "scraper"` flag shown as amber badge in UI.

**Timeout budget:** The orchestrator must complete within Vercel's 10s serverless limit. Allocate per-drug: Precios Claros step 1 max **2s**, step 2 max **3s**. If either exceeds its budget, skip to fallback immediately. Farmacity scrape max **4s**. Total worst-case per drug: ~9s (safe margin for one drug; parallelize across drugs).

---

## Location Flow

1. `LocationBanner` component renders after extraction succeeds, before price fetch begins
2. Calls `navigator.geolocation.getCurrentPosition()`
3. On grant → lat/lng stored in page state, passed to `POST /api/prices`
4. On deny/error/timeout → silent fallback to Buenos Aires center (`-34.6037, -58.3816`)
5. Each result card shows `locationUsed: "gps" | "fallback-bsas"` as a small label

---

## New Types (`types/prescription.ts`)

All types are defined as **Zod schemas** (following existing codebase convention) with TS types derived via `z.infer`. The existing `PharmacyPriceSchema`, `DrugPriceComparisonSchema`, and `PriceResultSchema` are **replaced** wholesale.

**Breaking change:** `isMockData: boolean` is removed from `PharmacyPriceSchema`. Replace with `source` union. Before implementing, grep for `isMockData` across the codebase and update every reference (currently: `PriceComparison.tsx` disclaimer logic, `lib/mock-prices.ts`).

```ts
// Zod schema definitions (TS types derived via z.infer)

PharmacyBranchSchema = z.object({
  chain: PharmacyNameSchema,         // "Farmacity" | "Dr. Ahorro" | "Vivo Más"
  branchName: z.string(),            // "Farmacity Palermo"
  address: z.string(),               // "Av. Santa Fe 1234, CABA"
  price: z.number().nullable(),
  distanceKm: z.number().nullable(), // null for scraper results (no geolocation)
  url: z.string().nullable(),
  source: z.enum(["precios-claros", "scraper", "mock"]),
})

DrugPriceComparisonSchema = z.object({
  drugName: z.string(),
  bestPerChain: z.array(PharmacyBranchSchema),  // 1 per chain — cheapest branch
  allBranches: z.array(PharmacyBranchSchema),   // full list for expand panel
  queriedAt: z.string(),
  locationUsed: z.enum(["gps", "fallback-bsas"]),
  found: z.boolean(),  // false when no results from any source
})

PriceResultSchema = z.object({
  comparisons: z.array(DrugPriceComparisonSchema),  // one entry per requested drug
})
```

**Sort order for `allBranches`:** Sort by `distanceKm` ascending. Branches where `distanceKm` is null (scraper-sourced, no geolocation) sort **last**.

**Partial failures:** `comparisons` always contains one entry per requested drug name. If a drug fails all sources, its entry has `found: false`, `bestPerChain: []`, `allBranches: []`. The API never returns a partial array.

**`PriceRequestSchema`** (also in `types/prescription.ts`) is updated to:
```ts
z.object({
  drugNames: z.array(z.string()).min(1),
  lat: z.number().optional(),
  lng: z.number().optional(),
})
```

---

## UI Components

### `LocationBanner`
- Thin banner above price section
- "¿Podemos usar tu ubicación para mostrarte las farmacias más cercanas?"
- Buttons: **Permitir** / **No gracias**
- Clicking **No gracias** immediately resolves location as `fallback-bsas` and cancels any pending browser geolocation prompt (do not await the browser result after this click)
- Clicking **Permitir** calls `getCurrentPosition()`; if the browser then denies, silently fall back — do not show an error
- Banner disappears once either button is clicked (user action takes precedence over browser prompt outcome)
- Only shown once per session (no re-prompting)

### `PriceComparisonCard` (per drug)
- Header: drug name + location indicator (`📍 usando tu ubicación` or `📍 Buenos Aires`)
- **Best price row** (green highlight): chain name, branch address, distance, price
- **Other chain rows**: muted, same structure
- **"Ver N sucursales más cercanas"** expand toggle → reveals `allBranches` sorted by distance
- Unavailable drugs show "—" with a muted note

### `PriceComparison` (container, updated)
- Renders `PriceComparisonCard` per drug instead of the current grid
- Retains disclaimer + timestamp footer
- Amber badge on cards where `source === "scraper"` (no address available)

---

## API Changes (`/api/prices`)

**Request:** `{ drugNames: string[], lat?: number, lng?: number }`
**Response:** unchanged envelope `{ success: true, data: PriceResult }`

---

## Files

| Action | Path | Purpose |
|--------|------|---------|
| Create | `lib/precios-claros.ts` | Government API client (text search + price lookup) |
| Create | `lib/farmacity-scraper.ts` | Cheerio scraper for Farmacity search page (fallback) |
| Modify | `lib/scraper.ts` | Hybrid orchestrator: PC first, scraper fallback. **Remove any existing Playwright imports/references** — Playwright is not compatible with Vercel serverless and will cause deployment failure. |
| Modify | `app/api/prices/route.ts` | Accept `lat?`, `lng?`; call new scraper |
| Modify | `types/prescription.ts` | Add `PharmacyBranch`, update `DrugPriceComparison` |
| Create | `app/components/PriceComparisonCard.tsx` | New per-drug card UI |
| Create | `app/components/LocationBanner.tsx` | Location permission prompt |
| Modify | `app/components/PriceComparison.tsx` | Use new cards, drop old grid |
| Modify | `app/page.tsx` | Add location state, pass to `callPrices` |
| Modify | `lib/mock-prices.ts` | Update shape to match new `DrugPriceComparison` type |

---

## Verification

1. Upload a prescription PDF → extraction succeeds → `LocationBanner` appears
2. Grant location → prices load with real addresses and distances
3. Deny location → prices load with Buenos Aires fallback label
4. Expand a drug card → full branch list shown sorted by distance
5. Precios Claros unreachable (mock network block) → Farmacity fallback fires, amber badge shown
6. Drug not found anywhere → card shows "—" gracefully, no crash
7. All copy is in Spanish; disclaimer visible; timestamp shown
