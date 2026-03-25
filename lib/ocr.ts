import { PDFParse } from "pdf-parse";
import Groq from "groq-sdk";
import { ExtractionResultSchema, MAX_USER_CONTEXT_LENGTH } from "@/types/prescription";
import type { ExtractionResult } from "@/types/prescription";
import { GROQ_TIMEOUT_MS } from "@/lib/constants";

// NOTE: We keep the double-quote strip as defense-in-depth alongside XML escaping in wrapUserContext.
export function sanitizeUserContext(input: string): string {
  const truncated = input.slice(0, MAX_USER_CONTEXT_LENGTH);
  return truncated.replace(/[^\P{C}\n\t]/gu, "").replace(/"/g, "");
}

export function wrapUserContext(input: string): string {
  const escaped = input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  return `<user_context>${escaped}</user_context>`;
}

function getGroqClient(): Groq {
  if (!process.env.GROQ_API_KEY) {
    throw new Error("GROQ_API_KEY environment variable is not set");
  }
  return new Groq({ apiKey: process.env.GROQ_API_KEY });
}

async function extractTextFromPdf(pdfBuffer: Buffer): Promise<string> {
  const parser = new PDFParse({ data: pdfBuffer });
  const result = await parser.getText();
  await parser.destroy();
  return result.text;
}

const EXTRACTION_PROMPT = `Sos un asistente especializado en leer recetas médicas electrónicas argentinas.

Se te va a dar el texto extraído de una receta médica en PDF. Tu tarea es identificar y estructurar los medicamentos recetados.

REGLAS IMPORTANTES:
- El campo "Diagnóstico:" o "Dx:" contiene la enfermedad del paciente — NO es un medicamento. Ignoralo.
- "Rp/" o "Rp:" es el inicio de la lista de medicamentos.
- Formato típico de línea de medicamento: "NOMBRE_GENÉRICO dosis / (SUGERENCIA >> MarcaComercial dosis)".
  El medicamento recetado es SIEMPRE el que está ANTES del "/". Lo que está después de "SUGERENCIA >>" es solo una sugerencia de marca comercial — NO es un medicamento separado ni el nombre principal.
  Ejemplo: "ROSUVASTATINA 5 mg / (SUGERENCIA >> HIPOLIPOL 5 mg)" → genericName: "ROSUVASTATINA", name: "HIPOLIPOL", dose: "5 mg".
- Otro formato: "NOMBRE - principioActivo - dosis" → name: NOMBRE, genericName: principioActivo, dose: dosis.
- "Cantidad: N" o "N (texto) tratamiento prolongado" indican cantidad/duración, no un medicamento.
- Si un campo no está especificado, devolvé null y confidence "low". Nunca inventes datos.
- Si un campo está presente pero es ambiguo, usá confidence "medium".
- Si un campo está claramente especificado, usá confidence "high".
- isControlledSubstance: true solo para opioides, benzodiazepinas, psicotrópicos.

Respondé únicamente con JSON válido con esta estructura:
{
  "medications": [
    {
      "name": {"value": "nombre comercial o null", "confidence": "high|medium|low"},
      "genericName": {"value": "nombre genérico o null", "confidence": "high|medium|low"},
      "dose": {"value": "dosis y unidad o null", "confidence": "high|medium|low"},
      "frequency": {"value": "frecuencia o null", "confidence": "high|medium|low"},
      "duration": {"value": "duración o null", "confidence": "high|medium|low"},
      "route": {"value": "vía de administración o null", "confidence": "high|medium|low"},
      "specialInstructions": {"value": "instrucciones especiales o null", "confidence": "high|medium|low"},
      "isControlledSubstance": false
    }
  ],
  "rawPrescriptionNotes": "string plano o null — cualquier texto que no sea un medicamento",
  "detectedSpecialty": "string plano o null — NUNCA un objeto, solo texto como 'Médico Dermatólogo'",
  "detectedInstitution": "string plano o null — NUNCA un objeto, solo texto como 'Clínica Adventista'"
}`;

// Coerce a value that should be string|null but the model may return as an object
function coerceStringField(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const inner = obj.value ?? obj.name ?? obj.text ?? obj.specialty ?? obj.institution;
    return inner ? String(inner).trim() || null : null;
  }
  return String(value).trim() || null;
}

const CONFIDENCE_FIELDS = [
  "name", "genericName", "dose", "frequency", "duration", "route", "specialInstructions",
] as const;

function coerceConfidenceField(value: unknown): { value: string | null; confidence: string } {
  if (value === null || value === undefined) return { value: null, confidence: "low" };
  if (typeof value === "string") return { value: value.trim() || null, confidence: "high" };
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return {
      value: obj.value != null ? String(obj.value).trim() || null : null,
      confidence: typeof obj.confidence === "string" ? obj.confidence : "medium",
    };
  }
  return { value: String(value), confidence: "medium" };
}

function sanitizeMedication(med: unknown): unknown {
  if (typeof med !== "object" || med === null) return med;
  const obj = med as Record<string, unknown>;
  const result: Record<string, unknown> = { ...obj };
  for (const field of CONFIDENCE_FIELDS) {
    result[field] = coerceConfidenceField(obj[field]);
  }
  return result;
}

function sanitizeGroqResponse(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const obj = raw as Record<string, unknown>;
  return {
    ...obj,
    detectedSpecialty: coerceStringField(obj.detectedSpecialty),
    detectedInstitution: coerceStringField(obj.detectedInstitution),
    rawPrescriptionNotes: coerceStringField(obj.rawPrescriptionNotes),
    medications: Array.isArray(obj.medications)
      ? obj.medications.map(sanitizeMedication)
      : [],
  };
}

async function parseWithGroq(
  rawText: string,
  userContext: string | null
): Promise<ExtractionResult> {
  const groq = getGroqClient();

  const userMessage = userContext
    ? `Texto de la receta:\n\n${rawText}\n\nContexto adicional del paciente:\n${wrapUserContext(sanitizeUserContext(userContext))}`
    : `Texto de la receta:\n\n${rawText}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);

  let response: Awaited<ReturnType<typeof groq.chat.completions.create>>;
  try {
    response = await groq.chat.completions.create(
      {
        model: "llama-3.3-70b-versatile",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: EXTRACTION_PROMPT },
          { role: "user", content: userMessage },
        ],
      },
      { signal: controller.signal }
    );
  } finally {
    clearTimeout(timeout);
  }

  const text = response.choices[0].message.content;
  if (!text) throw new Error("Empty response from model");

  let parsed: unknown;
  try {
    parsed = sanitizeGroqResponse(JSON.parse(text));
  } catch {
    throw new SyntaxError("Model returned non-JSON response");
  }
  return ExtractionResultSchema.parse(parsed);
}

export async function extractPrescription(
  fileBuffer: Buffer,
  mimeType: string,
  userContext: string | null
): Promise<ExtractionResult> {
  if (mimeType !== "application/pdf") {
    throw new Error("UNSUPPORTED_TYPE");
  }

  const rawText = await extractTextFromPdf(fileBuffer);
  if (rawText.trim().length < 20) {
    throw new Error("PDF_NO_TEXT");
  }

  return parseWithGroq(rawText, userContext);
}
