import type { DrugPriceComparison } from "@/types/prescription";

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

interface CacheEntry {
  data: DrugPriceComparison;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

function normalizeKey(drugName: string): string {
  return drugName.toLowerCase().trim();
}

export function getCached(drugName: string): DrugPriceComparison | null {
  const key = normalizeKey(drugName);
  const entry = cache.get(key);
  if (!entry) return null;

  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }

  return entry.data;
}

export function setCached(drugName: string, data: DrugPriceComparison): void {
  const key = normalizeKey(drugName);
  cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}
