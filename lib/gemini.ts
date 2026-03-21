import { GoogleGenerativeAI } from "@google/generative-ai";
import { ExtractionResultSchema, MAX_USER_CONTEXT_LENGTH } from "@/types/prescription";
import type { ExtractionResult } from "@/types/prescription";

function getGeminiClient(): GoogleGenerativeAI {
  if (!process.env.GOOGLE_API_KEY) {
    throw new Error("GOOGLE_API_KEY environment variable is not set");
  }
  return new GoogleGenerativeAI(process.env.GOOGLE_API_KEY);
}

export function sanitizeUserContext(input: string): string {
  // Truncate to max length
  const truncated = input.slice(0, MAX_USER_CONTEXT_LENGTH);
  // Strip control characters (keep printable + common whitespace)
  return truncated.replace(/[^\P{C}\n\t]/gu, "").replace(/"/g, "");
}

const EXTRACTION_PROMPT = `You are a medical prescription reader specialized in Argentine handwritten prescriptions.

Analyze the provided prescription image and extract every medication listed.

For each medication, extract these fields:
- name: brand name as written
- genericName: generic/drug name if visible (often in parentheses or smaller text)
- dose: dosage amount and unit (e.g., "500 mg", "10 mg/ml")
- frequency: how often to take it (e.g., "cada 8 horas", "una vez al día")
- duration: treatment length if specified (e.g., "7 días", "por 30 días")
- route: route of administration (e.g., "oral", "tópico", "intramuscular")
- specialInstructions: any special notes (e.g., "tomar con comida", "no mezclar con alcohol")

For EACH field independently, assign a confidence value:
- "high": clearly legible, you are certain
- "medium": partially legible, reasonable inference from context
- "low": illegible or highly uncertain

CRITICAL RULES:
- When a field is illegible, set its value to null and confidence to "low". NEVER guess or fabricate a value.
- If the prescription appears to be for a controlled substance (e.g., opioids, benzodiazepines, psychotropics), set isControlledSubstance to true.
- Also extract: detectedSpecialty (medical specialty if visible on the letterhead or stamp) and detectedInstitution (hospital or clinic name if visible).
- rawPrescriptionNotes: any general text on the prescription that isn't a specific medication (e.g., "reposo 48hs", "control en 2 semanas").

Respond with valid JSON matching this structure:
{
  "medications": [
    {
      "name": {"value": "string or null", "confidence": "high|medium|low"},
      "genericName": {"value": "string or null", "confidence": "high|medium|low"},
      "dose": {"value": "string or null", "confidence": "high|medium|low"},
      "frequency": {"value": "string or null", "confidence": "high|medium|low"},
      "duration": {"value": "string or null", "confidence": "high|medium|low"},
      "route": {"value": "string or null", "confidence": "high|medium|low"},
      "specialInstructions": {"value": "string or null", "confidence": "high|medium|low"},
      "isControlledSubstance": false
    }
  ],
  "rawPrescriptionNotes": "string or null",
  "detectedSpecialty": "string or null",
  "detectedInstitution": "string or null"
}`;

export function buildExtractionPrompt(userContext: string | null): string {
  if (!userContext) return EXTRACTION_PROMPT;

  const sanitized = sanitizeUserContext(userContext);
  return `${EXTRACTION_PROMPT}

ADDITIONAL CONTEXT FROM PATIENT: "${sanitized}". Use this to help disambiguate unclear handwriting, but do not invent medications based on context alone.`;
}

export async function extractPrescription(
  imageBase64: string,
  mimeType: string,
  userContext: string | null
): Promise<ExtractionResult> {
  const genAI = getGeminiClient();
  const model = genAI.getGenerativeModel({
    model: "gemini-1.5-flash",
    generationConfig: {
      responseMimeType: "application/json",
    },
  });

  const prompt = buildExtractionPrompt(userContext);

  const result = await model.generateContent([
    prompt,
    {
      inlineData: {
        data: imageBase64,
        mimeType,
      },
    },
  ]);

  const text = result.response.text();
  const parsed = JSON.parse(text);
  const validated = ExtractionResultSchema.parse(parsed);
  return validated;
}
