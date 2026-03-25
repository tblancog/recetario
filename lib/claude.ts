import Groq from "groq-sdk";
import { InterpretationResultSchema } from "@/types/prescription";
import type {
  ExtractionResult,
  PrescriptionContext,
  InterpretationResult,
} from "@/types/prescription";
import { wrapUserContext, sanitizeUserContext } from "@/lib/ocr";
import { GROQ_TIMEOUT_MS } from "@/lib/constants";

function getGroqClient(): Groq {
  if (!process.env.GROQ_API_KEY) {
    throw new Error("GROQ_API_KEY environment variable is not set");
  }
  return new Groq({ apiKey: process.env.GROQ_API_KEY });
}

const SYSTEM_PROMPT = `Sos un asistente médico informativo para pacientes argentinos. Tu tarea es explicar medicamentos recetados en español argentino claro y simple.

REGLAS:
- Usá español argentino (voseo, terminología local).
- Respondé ÚNICAMENTE con un objeto JSON válido con la clave "cards" conteniendo un array, sin markdown ni preámbulo.
- Generá una tarjeta de explicación por cada medicamento dentro del array "cards".
- Nunca des consejos de dosificación más allá de lo que dice la receta.
- Si algún campo del medicamento tiene confianza "medium" o "low", incluí un confidence_warning explicando qué dato es incierto.
- Cada tarjeta DEBE terminar con el disclaimer: "⚠️ Esta información es orientativa. Consultá siempre con tu médico o farmacéutico antes de tomar cualquier medicación."

Formato de respuesta:
{
  "cards": [
    {
      "name": "nombre del medicamento en lenguaje simple",
      "purpose": "para qué se usa",
      "howToTake": "cómo tomarlo según la receta",
      "sideEffects": "efectos secundarios comunes a tener en cuenta",
      "confidenceWarning": "advertencia si hay datos inciertos o null si todos los datos son confiables",
      "disclaimer": "⚠️ Esta información es orientativa. Consultá siempre con tu médico o farmacéutico antes de tomar cualquier medicación."
    }
  ]
}`;

export function buildUserPrompt(
  extraction: ExtractionResult,
  context: PrescriptionContext
): string {
  const lines: string[] = [
    "Medicamentos extraídos de la receta:",
    JSON.stringify(extraction.medications, null, 2),
  ];

  if (context.detectedSpecialty) {
    lines.push(`\nEspecialidad médica: ${context.detectedSpecialty}`);
  }
  if (context.detectedInstitution) {
    lines.push(`Institución: ${context.detectedInstitution}`);
  }
  if (context.userProvided) {
    lines.push(`\nContexto del paciente:\n${wrapUserContext(sanitizeUserContext(context.userProvided))}`);
  }

  lines.push("\nGenerá una tarjeta de explicación para cada medicamento.");
  return lines.join("\n");
}

export async function interpretPrescription(
  extraction: ExtractionResult,
  context: PrescriptionContext
): Promise<InterpretationResult> {
  const groq = getGroqClient();
  const userPrompt = buildUserPrompt(extraction, context);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);

  let response: Awaited<ReturnType<typeof groq.chat.completions.create>>;
  try {
    response = await groq.chat.completions.create(
      {
        model: "llama-3.3-70b-versatile",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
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
    parsed = JSON.parse(text);
  } catch {
    throw new SyntaxError(`Model returned non-JSON response: ${text.slice(0, 200)}`);
  }

  const validated = InterpretationResultSchema.parse(parsed);
  return validated;
}
