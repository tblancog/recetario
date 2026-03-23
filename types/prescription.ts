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

export const PharmacyNameSchema = z.enum(["Farmacity", "Dr. Ahorro", "Precio Sugerido"]);
export type PharmacyName = z.infer<typeof PharmacyNameSchema>;

export const PharmacyBranchSchema = z.object({
  chain: PharmacyNameSchema,
  branchName: z.string(),
  address: z.string(),
  price: z.number().nullable(),
  distanceKm: z.number().nullable(),
  url: z.string().nullable(),
  source: z.enum(["precios-claros", "scraper", "farmacity", "alfabeta", "mock"]),
});
export type PharmacyBranch = z.infer<typeof PharmacyBranchSchema>;

export const DrugPriceComparisonSchema = z.object({
  drugName: z.string(),
  bestPerChain: z.array(PharmacyBranchSchema),
  allBranches: z.array(PharmacyBranchSchema),
  queriedAt: z.string(),
  locationUsed: z.enum(["gps", "fallback-bsas"]),
  found: z.boolean(),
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
  lat: z.number().optional(),
  lng: z.number().optional(),
});
export type PriceRequest = z.infer<typeof PriceRequestSchema>;

// --- Constants ---

export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
export const ACCEPTED_FILE_TYPES = ["application/pdf"] as const;
export const MAX_USER_CONTEXT_LENGTH = 500;
