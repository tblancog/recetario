import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getCached, setCached } from "@/lib/price-cache";
import type { DrugPriceComparison } from "@/types/prescription";

function makeDrugComparison(drugName: string): DrugPriceComparison {
  return {
    drugName,
    bestPerChain: [],
    allBranches: [],
    queriedAt: new Date().toISOString(),
    locationUsed: "fallback-bsas",
    found: true,
  };
}

describe("price-cache", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns null for uncached drug", () => {
    expect(getCached("nonexistent")).toBeNull();
  });

  it("stores and retrieves cached data", () => {
    const data = makeDrugComparison("ibuprofeno");
    setCached("ibuprofeno", data);
    expect(getCached("ibuprofeno")).toEqual(data);
  });

  it("normalizes keys (case + whitespace)", () => {
    const data = makeDrugComparison("Ibuprofeno");
    setCached("  Ibuprofeno  ", data);
    expect(getCached("ibuprofeno")).toEqual(data);
    expect(getCached("  IBUPROFENO ")).toEqual(data);
  });

  it("returns null and deletes entry after TTL expires", () => {
    const data = makeDrugComparison("amoxicilina");
    setCached("amoxicilina", data);
    expect(getCached("amoxicilina")).toEqual(data);

    // Advance 31 minutes (past 30-minute TTL)
    vi.advanceTimersByTime(31 * 60 * 1000);
    expect(getCached("amoxicilina")).toBeNull();
  });

  it("returns data within TTL window", () => {
    const data = makeDrugComparison("paracetamol");
    setCached("paracetamol", data);

    vi.advanceTimersByTime(29 * 60 * 1000);
    expect(getCached("paracetamol")).toEqual(data);
  });
});
