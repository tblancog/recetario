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
      return errorResponse("INVALID_INPUT", "Se requiere un array de nombres de medicamentos.", 400);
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
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    console.error("Prices API error:", errorMessage);
    return errorResponse("INTERNAL_ERROR", "Error al obtener los precios.", 500);
  }
}
