import { NextRequest } from "next/server";
import { successResponse, errorResponse } from "@/lib/api-response";
import { extractPrescription } from "@/lib/gemini";
import { ACCEPTED_IMAGE_TYPES, MAX_FILE_SIZE } from "@/types/prescription";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const userContext = formData.get("userContext");

    // Validate file exists
    if (!file || !(file instanceof File)) {
      return errorResponse("NO_FILE", "No se recibió ningún archivo.", 400);
    }

    // Validate file type
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type as typeof ACCEPTED_IMAGE_TYPES[number])) {
      return errorResponse(
        "INVALID_FILE_TYPE",
        "Solo se aceptan imágenes JPEG, PNG o WebP.",
        400
      );
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      return errorResponse(
        "FILE_TOO_LARGE",
        "La imagen no puede superar los 5 MB.",
        400
      );
    }

    // Convert to base64
    const buffer = await file.arrayBuffer();
    const base64 = Buffer.from(buffer).toString("base64");

    // Extract user context if provided
    const contextStr =
      typeof userContext === "string" && userContext.trim()
        ? userContext.trim()
        : null;

    // Call Gemini
    const extraction = await extractPrescription(base64, file.type, contextStr);

    return successResponse(extraction);
  } catch (error) {
    console.error("Extract API error:", error);

    if (error instanceof SyntaxError) {
      return errorResponse(
        "EXTRACTION_PARSE_ERROR",
        "No se pudo interpretar la respuesta del modelo.",
        502
      );
    }

    // Zod validation error
    if (error instanceof Error && error.name === "ZodError") {
      return errorResponse(
        "EXTRACTION_PARSE_ERROR",
        "La respuesta del modelo no tiene el formato esperado.",
        502
      );
    }

    return errorResponse(
      "EXTRACTION_FAILED",
      "Error al procesar la receta. Intentá de nuevo.",
      502
    );
  }
}
