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
