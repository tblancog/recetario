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
