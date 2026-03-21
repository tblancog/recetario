import { describe, it, expect } from "vitest";
import {
  PharmacyBranchSchema,
  DrugPriceComparisonSchema,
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

  it("parsed PharmacyBranch output does not contain isMockData", () => {
    const result = PharmacyBranchSchema.safeParse({
      chain: "Farmacity",
      branchName: "x",
      address: "x",
      price: null,
      distanceKm: null,
      url: null,
      source: "mock",
      isMockData: true, // extra field — Zod should strip it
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
