import { z } from "zod";

// --- Confidence ---

export const ConfidenceSchema = z.enum(["high", "medium", "low"]);
export type Confidence = z.infer<typeof ConfidenceSchema>;

export const confidenceField = <T extends z.ZodTypeAny>(schema: T) =>
  z.object({
    value: schema.nullable(),
    confidence: ConfidenceSchema,
  });

export type ConfidenceField<T> = { value: T | null; confidence: Confidence };

// --- Extraction (Gemini output) ---

export const ExtractedMedicationSchema = z.object({
  name: confidenceField(z.string()),
  genericName: confidenceField(z.string()),
  dose: confidenceField(z.string()),
  frequency: confidenceField(z.string()),
  duration: confidenceField(z.string()),
  route: confidenceField(z.string()),
  specialInstructions: confidenceField(z.string()),
  isControlledSubstance: z.boolean(),
});
export type ExtractedMedication = z.infer<typeof ExtractedMedicationSchema>;

export const ExtractionResultSchema = z.object({
  medications: z.array(ExtractedMedicationSchema),
  rawPrescriptionNotes: z.string().nullable(),
  detectedSpecialty: z.string().nullable(),
  detectedInstitution: z.string().nullable(),
});
export type ExtractionResult = z.infer<typeof ExtractionResultSchema>;

// --- Context ---

export const PrescriptionContextSchema = z.object({
  userProvided: z.string().nullable(),
  detectedSpecialty: z.string().nullable(),
  detectedInstitution: z.string().nullable(),
});
export type PrescriptionContext = z.infer<typeof PrescriptionContextSchema>;

// --- Interpretation (Claude output) ---

export const MedicationCardSchema = z.object({
  name: z.string(),
  purpose: z.string(),
  howToTake: z.string(),
  sideEffects: z.string(),
  confidenceWarning: z.string().nullable(),
  disclaimer: z.string(),
});
export type MedicationCard = z.infer<typeof MedicationCardSchema>;

export const InterpretationResultSchema = z.object({
  cards: z.array(MedicationCardSchema),
});
export type InterpretationResult = z.infer<typeof InterpretationResultSchema>;

// --- Prices ---

export const PharmacyNameSchema = z.enum(["Farmacity", "Dr. Ahorro", "Vivo Más"]);
export type PharmacyName = z.infer<typeof PharmacyNameSchema>;

export const PharmacyPriceSchema = z.object({
  pharmacy: PharmacyNameSchema,
  price: z.number().nullable(),
  url: z.string().nullable(),
  isMockData: z.boolean(),
});
export type PharmacyPrice = z.infer<typeof PharmacyPriceSchema>;

export const DrugPriceComparisonSchema = z.object({
  drugName: z.string(),
  prices: z.array(PharmacyPriceSchema),
  queriedAt: z.string(),
});
export type DrugPriceComparison = z.infer<typeof DrugPriceComparisonSchema>;

export const PriceResultSchema = z.object({
  comparisons: z.array(DrugPriceComparisonSchema),
});
export type PriceResult = z.infer<typeof PriceResultSchema>;

// --- API Response Envelope ---

export const ApiSuccessSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({ success: z.literal(true), data: dataSchema });

export const ApiErrorSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

// --- Request Schemas (for API route validation) ---

export const InterpretRequestSchema = z.object({
  extraction: ExtractionResultSchema,
  context: PrescriptionContextSchema,
});
export type InterpretRequest = z.infer<typeof InterpretRequestSchema>;

export const PriceRequestSchema = z.object({
  drugNames: z.array(z.string()).min(1),
});
export type PriceRequest = z.infer<typeof PriceRequestSchema>;

// --- Constants ---

export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_USER_CONTEXT_LENGTH = 500;
