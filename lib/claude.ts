import Anthropic from "@anthropic-ai/sdk";
import { InterpretationResultSchema } from "@/types/prescription";
import type {
  ExtractionResult,
  PrescriptionContext,
  InterpretationResult,
} from "@/types/prescription";

function getAnthropicClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY environment variable is not set");
  }
  return new Anthropic();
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
    lines.push(`Contexto del paciente: ${context.userProvided}`);
  }

  lines.push("\nGenerá una tarjeta de explicación para cada medicamento.");
  return lines.join("\n");
}

export async function interpretPrescription(
  extraction: ExtractionResult,
  context: PrescriptionContext
): Promise<InterpretationResult> {
  const userPrompt = buildUserPrompt(extraction, context);

  const anthropic = getAnthropicClient();
  const message = await anthropic.messages.create({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 4096,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userPrompt }],
  });

  const textBlock = message.content.find((block: Anthropic.ContentBlock) => block.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("No text content in Claude response");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(textBlock.text);
  } catch {
    throw new SyntaxError(`Claude returned non-JSON response: ${textBlock.text.slice(0, 200)}`);
  }

  const validated = InterpretationResultSchema.parse(parsed);
  return validated;
}
