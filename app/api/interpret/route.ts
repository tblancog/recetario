import { NextRequest } from "next/server";
import { successResponse, errorResponse } from "@/lib/api-response";
import { interpretPrescription } from "@/lib/claude";
import { InterpretRequestSchema } from "@/types/prescription";
import { ZodError } from "zod";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Validate request body
    const parseResult = InterpretRequestSchema.safeParse(body);
    if (!parseResult.success) {
      return errorResponse(
        "INVALID_INPUT",
        "Los datos enviados no tienen el formato esperado.",
        400
      );
    }

    const { extraction, context } = parseResult.data;

    // Check non-empty medications
    if (extraction.medications.length === 0) {
      return errorResponse(
        "NO_MEDICATIONS",
        "No se encontraron medicamentos para interpretar.",
        400
      );
    }

    // Call Claude
    const interpretation = await interpretPrescription(extraction, context);

    return successResponse(interpretation);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    console.error("Interpret API error:", errorMessage);

    if (error instanceof SyntaxError) {
      return errorResponse(
        "INTERPRETATION_PARSE_ERROR",
        "No se pudo interpretar la respuesta del modelo.",
        502
      );
    }

    if (error instanceof ZodError) {
      return errorResponse(
        "INTERPRETATION_PARSE_ERROR",
        "La respuesta del modelo no tiene el formato esperado.",
        502
      );
    }

    if (error instanceof Error && error.name === "AbortError") {
      return errorResponse(
        "TIMEOUT",
        "El servidor tardó demasiado en responder. Intentá de nuevo.",
        504,
      );
    }

    return errorResponse(
      "INTERPRETATION_FAILED",
      "Error al generar las explicaciones. Intentá de nuevo.",
      502
    );
  }
}
