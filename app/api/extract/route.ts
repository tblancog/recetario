import { NextRequest } from "next/server";
import { successResponse, errorResponse } from "@/lib/api-response";
import { extractPrescription } from "@/lib/ocr";
import { validatePdfMagicBytes } from "@/lib/file-validation";
import { ACCEPTED_FILE_TYPES, MAX_FILE_SIZE } from "@/types/prescription";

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
    if (
      !ACCEPTED_FILE_TYPES.includes(
        file.type as (typeof ACCEPTED_FILE_TYPES)[number],
      )
    ) {
      return errorResponse(
        "INVALID_FILE_TYPE",
        "Solo se aceptan archivos PDF.",
        400,
      );
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      return errorResponse(
        "FILE_TOO_LARGE",
        "El PDF no puede superar los 5 MB.",
        400,
      );
    }

    // Convert to Buffer
    const buffer = Buffer.from(await file.arrayBuffer());

    // Validate PDF magic bytes
    if (!validatePdfMagicBytes(buffer)) {
      return errorResponse(
        "INVALID_FILE_CONTENT",
        "El archivo no es un PDF válido.",
        400,
      );
    }

    // Extract user context if provided
    const contextStr =
      typeof userContext === "string" && userContext.trim()
        ? userContext.trim()
        : null;

    const extraction = await extractPrescription(buffer, file.type, contextStr);

    return successResponse(extraction);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    console.error("Extract API error:", errorMessage);

    if (error instanceof Error && error.message === "PDF_NO_TEXT") {
      return errorResponse(
        "PDF_NO_TEXT",
        "No se pudo extraer texto del PDF. Asegurate de que el PDF contenga texto seleccionable.",
        422,
      );
    }

    if (error instanceof Error && error.message === "UNSUPPORTED_TYPE") {
      return errorResponse(
        "UNSUPPORTED_TYPE",
        "Solo se aceptan archivos PDF.",
        400,
      );
    }

    if (error instanceof SyntaxError) {
      return errorResponse(
        "EXTRACTION_PARSE_ERROR",
        "No se pudo interpretar el texto extraído.",
        502,
      );
    }

    if (error instanceof Error && error.name === "ZodError") {
      return errorResponse(
        "EXTRACTION_PARSE_ERROR",
        "El texto extraído no tiene el formato esperado.",
        502,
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
      "EXTRACTION_FAILED",
      "Error al procesar la receta. Intentá de nuevo.",
      502,
    );
  }
}
