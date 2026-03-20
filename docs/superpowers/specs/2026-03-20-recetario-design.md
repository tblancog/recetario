# Recetario — Design Spec

Medical prescription reader for Argentine patients. Reads handwritten prescriptions
via a two-step AI pipeline and returns plain-Spanish explanations with price comparison.

## Decisions

- Client-side image upload, 5 MB max, JPEG/PNG/WebP only
- Single image per session
- Mock-only pharmacy prices for MVP (labeled as demo data)
- Two-phase results reveal: extraction first, then interpretation cards
- Sequential API calls from client (client orchestrates the pipeline)
- Optional patient context field to improve AI accuracy

## Architecture

```
Browser                         Server (Next.js API Routes)
  |                                  |
  |-- POST /api/extract ------------>|-- Gemini 1.5 Flash (vision)
  |<-- ExtractionResult -------------|
  |                                  |
  |-- POST /api/interpret ---------->|-- Claude Haiku
  |-- POST /api/prices ------------->|-- Mock price generator
  |   (parallel)                     |
  |<-- InterpretationResult ---------|
  |<-- PriceResult ------------------|
```

The client drives the flow: upload → extract → display extraction → fire interpret
and prices in parallel → display results. Each API route is independent and stateless.

### State Management

The app uses a single-page architecture with view states (upload → processing →
results) rather than separate routes. All pipeline state lives in a single React
`useReducer` with a discriminated union state machine:

```
idle → uploading → extracting → extracted → interpreting → complete
                                    ↓              ↓
                               extractionError  interpretError (partial result)
```

This avoids prop-drilling, makes state transitions explicit, and keeps the
uploaded image in memory (displayed alongside results for reference) without
needing a persistence layer. The reducer also holds the parallel prices fetch
state independently, since it runs concurrently with interpretation.

### API Contract Conventions

All API routes follow a consistent response envelope:

```typescript
// Success
{ success: true, data: T }

// Error
{ success: false, error: { code: string, message: string } }
```

Error codes are machine-readable (`INVALID_FILE_TYPE`, `EXTRACTION_FAILED`,
`MODEL_UNAVAILABLE`) so the frontend can map them to localized user-facing
messages without parsing strings. HTTP status codes follow REST conventions:
400 for client errors, 502 for upstream AI model failures, 500 for unexpected
server errors.

### Runtime Validation

API routes validate incoming data at the boundary using Zod schemas derived
from the shared TypeScript types. This provides runtime type safety for:
- Multipart form data on `/api/extract` (file type, size, optional context string)
- JSON body on `/api/interpret` (extraction result shape)
- JSON body on `/api/prices` (drug names array)
- AI model responses (Gemini JSON output, Claude JSON output)

Zod is the only additional runtime dependency beyond the AI SDKs. The schemas
live alongside the types in `/types/prescription.ts` and are the single source
of truth — TypeScript types are inferred from them via `z.infer<>`.

## Shared Types (`/types/prescription.ts`)

Types are defined as Zod schemas with inferred TypeScript types. This gives
compile-time safety in components and runtime validation at API boundaries
from a single definition.

```typescript
import { z } from "zod";

const ConfidenceSchema = z.enum(["high", "medium", "low"]);
type Confidence = z.infer<typeof ConfidenceSchema>;

const confidenceField = <T extends z.ZodTypeAny>(schema: T) =>
  z.object({
    value: schema.nullable(),
    confidence: ConfidenceSchema,
  });

type ConfidenceField<T> = { value: T | null; confidence: Confidence };

const ExtractedMedicationSchema = z.object({
  name: confidenceField(z.string()),
  genericName: confidenceField(z.string()),
  dose: confidenceField(z.string()),
  frequency: confidenceField(z.string()),
  duration: confidenceField(z.string()),
  route: confidenceField(z.string()),
  specialInstructions: confidenceField(z.string()),
  isControlledSubstance: z.boolean(),
});
type ExtractedMedication = z.infer<typeof ExtractedMedicationSchema>;

const ExtractionResultSchema = z.object({
  medications: z.array(ExtractedMedicationSchema),
  rawPrescriptionNotes: z.string().nullable(),
  detectedSpecialty: z.string().nullable(),
  detectedInstitution: z.string().nullable(),
});
type ExtractionResult = z.infer<typeof ExtractionResultSchema>;

const PrescriptionContextSchema = z.object({
  userProvided: z.string().nullable(),
  detectedSpecialty: z.string().nullable(),
  detectedInstitution: z.string().nullable(),
});
type PrescriptionContext = z.infer<typeof PrescriptionContextSchema>;

const MedicationCardSchema = z.object({
  name: z.string(),
  purpose: z.string(),
  howToTake: z.string(),
  sideEffects: z.string(),
  confidenceWarning: z.string().nullable(),
  disclaimer: z.string(),
});
type MedicationCard = z.infer<typeof MedicationCardSchema>;

const InterpretationResultSchema = z.object({
  cards: z.array(MedicationCardSchema),
});
type InterpretationResult = z.infer<typeof InterpretationResultSchema>;

const PharmacyNameSchema = z.enum(["Farmacity", "Dr. Ahorro", "Vivo Más"]);

const PharmacyPriceSchema = z.object({
  pharmacy: PharmacyNameSchema,
  price: z.number().nullable(),
  url: z.string().nullable(),
  isMockData: z.boolean(),
});
type PharmacyPrice = z.infer<typeof PharmacyPriceSchema>;

const DrugPriceComparisonSchema = z.object({
  drugName: z.string(),
  prices: z.array(PharmacyPriceSchema),
  queriedAt: z.string(),
});
type DrugPriceComparison = z.infer<typeof DrugPriceComparisonSchema>;

const PriceResultSchema = z.object({
  comparisons: z.array(DrugPriceComparisonSchema),
});
type PriceResult = z.infer<typeof PriceResultSchema>;
```

## API Route: `/api/extract` (POST)

Receives image as `multipart/form-data` with optional `userContext` string field.

**Flow:**
1. Parse multipart form data (Next.js built-in `request.formData()`)
2. Validate file: Zod schema checks MIME type against allowlist, size ≤5 MB
3. Convert image buffer to base64
4. Send to Gemini 1.5 Flash with extraction prompt and `responseMimeType: "application/json"`
5. Parse Gemini response through `ExtractionResultSchema.safeParse()`
6. On validation failure: return 502 with `EXTRACTION_PARSE_ERROR`
7. On success: return `{ success: true, data: ExtractionResult }`

Using Gemini's `responseMimeType: "application/json"` forces structured JSON
output at the model level, reducing prompt-injection-style failures where the
model wraps JSON in markdown fences or adds preamble.

**Gemini extraction prompt:**

```
You are a medical prescription reader specialized in Argentine handwritten prescriptions.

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

{userContext ? `ADDITIONAL CONTEXT FROM PATIENT: "${userContext}". Use this to help disambiguate unclear handwriting, but do not invent medications based on context alone.` : ''}

Respond with valid JSON matching this structure:
{
  "medications": [
    {
      "name": {"value": string | null, "confidence": "high"|"medium"|"low"},
      "genericName": {"value": string | null, "confidence": "high"|"medium"|"low"},
      "dose": {"value": string | null, "confidence": "high"|"medium"|"low"},
      "frequency": {"value": string | null, "confidence": "high"|"medium"|"low"},
      "duration": {"value": string | null, "confidence": "high"|"medium"|"low"},
      "route": {"value": string | null, "confidence": "high"|"medium"|"low"},
      "specialInstructions": {"value": string | null, "confidence": "high"|"medium"|"low"},
      "isControlledSubstance": boolean
    }
  ],
  "rawPrescriptionNotes": string | null,
  "detectedSpecialty": string | null,
  "detectedInstitution": string | null
}
```

**Error responses:**
- `400 INVALID_FILE_TYPE` — not JPEG/PNG/WebP
- `400 FILE_TOO_LARGE` — exceeds 5 MB
- `400 NO_FILE` — missing file in form data
- `502 EXTRACTION_FAILED` — Gemini API error (timeout, rate limit, etc.)
- `502 EXTRACTION_PARSE_ERROR` — Gemini returned non-JSON or invalid structure
- `500 INTERNAL_ERROR` — unexpected server error

## API Route: `/api/interpret` (POST)

Receives JSON body with `extraction` (ExtractionResult) and `context` (PrescriptionContext).

**Flow:**
1. Validate body through Zod schema
2. Check medications array is non-empty (400 if empty)
3. Build user prompt with extraction data + context fields
4. Call Claude Haiku with system prompt + user prompt
5. Parse response through `InterpretationResultSchema.safeParse()`
6. Return `{ success: true, data: InterpretationResult }`

**System prompt:**

```
Sos un asistente médico informativo para pacientes argentinos. Tu tarea es explicar medicamentos recetados en español argentino claro y simple.

REGLAS:
- Usá español argentino (voseo, terminología local).
- Respondé ÚNICAMENTE con un objeto JSON válido con la clave "cards" conteniendo un array, sin markdown ni preámbulo.
- Generá una tarjeta de explicación por cada medicamento dentro del array "cards".
- Nunca des consejos de dosificación más allá de lo que dice la receta.
- Si algún campo del medicamento tiene confianza "medium" o "low", incluí un confidence_warning explicando qué dato es incierto.
- Cada tarjeta DEBE terminar con el disclaimer: "⚠️ Esta información es orientativa. Consultá siempre con tu médico o farmacéutico antes de tomar cualquier medicación."

Formato de cada tarjeta:
{
  "name": "nombre del medicamento en lenguaje simple",
  "purpose": "para qué se usa",
  "howToTake": "cómo tomarlo según la receta",
  "sideEffects": "efectos secundarios comunes a tener en cuenta",
  "confidenceWarning": "advertencia si hay datos inciertos" | null,
  "disclaimer": "⚠️ Esta información es orientativa..."
}
```

**User prompt (constructed per request):**

```
Medicamentos extraídos de la receta:
{JSON.stringify(extractionResult.medications, null, 2)}

{context.detectedSpecialty ? `Especialidad médica: ${context.detectedSpecialty}` : ''}
{context.detectedInstitution ? `Institución: ${context.detectedInstitution}` : ''}
{context.userProvided ? `Contexto del paciente: ${context.userProvided}` : ''}

Generá una tarjeta de explicación para cada medicamento.
```

**Error responses:**
- `400 INVALID_INPUT` — body doesn't match expected schema
- `400 NO_MEDICATIONS` — empty medications array
- `502 INTERPRETATION_FAILED` — Claude API error
- `502 INTERPRETATION_PARSE_ERROR` — Claude returned invalid JSON
- `500 INTERNAL_ERROR` — unexpected server error

## API Route: `/api/prices` (POST)

Receives `{ drugNames: string[] }` as JSON body.

**Flow (MVP — mock only):**
1. Validate input via Zod (non-empty string array)
2. For each drug name, generate deterministic mock prices using a simple
   string hash to seed the range ($1,500–$15,000 ARS)
3. Return `{ success: true, data: PriceResult }` with `isMockData: true`

Deterministic hashing means the same drug name always produces the same price,
which avoids confusing users if they somehow trigger the request twice.
Prices are formatted with `toLocaleString('es-AR')` on the frontend.

**Error responses:**
- `400 INVALID_INPUT` — missing or empty drugNames
- `500 INTERNAL_ERROR` — unexpected server error

## Frontend

### Single-Page Architecture

The app lives at `/` as a single page with view states managed by `useReducer`.
No client-side routing needed for three views. The URL stays at `/` throughout —
adding route segments adds complexity without user value for a stateless,
single-session flow.

### State Machine

```typescript
type AppState =
  | { phase: "idle" }
  | { phase: "uploading"; file: File; preview: string; context: string | null }
  | { phase: "extracting"; file: File; preview: string; context: string | null }
  | { phase: "extracted"; extraction: ExtractionResult; preview: string; context: string | null }
  | { phase: "interpreting"; extraction: ExtractionResult; preview: string; context: string | null }
  | { phase: "complete"; extraction: ExtractionResult; interpretation: InterpretationResult; preview: string }
  | { phase: "extractionError"; error: string }
  | { phase: "interpretError"; extraction: ExtractionResult; error: string; preview: string };

// Prices tracked independently since they run in parallel
type PriceState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "loaded"; data: PriceResult }
  | { status: "error"; error: string };
```

`preview` is an object URL created from the uploaded File via
`URL.createObjectURL()` — displayed alongside results so the user can
cross-reference the original prescription. Revoked on reset to avoid memory leaks.

### Components

| Component | Responsibility |
|---|---|
| `UploadForm` | Drop zone (drag/drop + click), file validation, context textarea, submit |
| `PrescriptionPreview` | Displays the uploaded image alongside results |
| `ExtractionCard` | One extracted medication: fields + confidence badges |
| `MedicationCard` | One Claude explanation card with confidence warnings |
| `PriceComparison` | Three-column pharmacy price grid per drug |
| `ConfidenceBadge` | Reusable badge: green (high), amber (medium), red (low) |
| `ErrorBanner` | Reusable error display with retry action |

Components are colocated in `/app/components/`. No barrel exports — direct
imports keep the dependency graph explicit and tree-shaking straightforward.

### Client-Side Validation

Validated before any API call:
- File type checked against `accept` attribute AND programmatic MIME check
- File size checked against 5 MB constant
- Inline error messages in Spanish, no toast notifications

## Error Handling

| Scenario | Detection | Response |
|---|---|---|
| Invalid file type/size | Client-side before upload | Inline error, no API call |
| Gemini can't read image | Empty medications array | "No pudimos leer esta receta. Probá con una foto más nítida." + retry |
| Gemini API down | 502 from `/api/extract` | "El servicio no está disponible. Intentá de nuevo en unos minutos." |
| All fields low confidence | Every confidence === "low" | Banner warning, interpretation still runs with warnings on every card |
| Claude API error | 502 from `/api/interpret` | Phase 1 stays visible, error replaces Phase 2 loader |
| Claude unparseable JSON | Zod validation fails | Same as Claude API error — graceful degradation |
| Price mock fails | 500 from `/api/prices` | "No se pudieron obtener precios." — results remain usable |

Each step degrades independently. Extraction failure blocks everything (no data).
Interpretation or price failure still delivers partial value.

## Tech Stack

- **Framework:** Next.js 15 (App Router), TypeScript, Tailwind CSS
- **Extraction:** Google Gemini 1.5 Flash (vision API, `responseMimeType: "application/json"`)
- **Interpretation:** Claude Haiku (`claude-haiku-4-5-20251001`)
- **Prices:** Deterministic mock generator (MVP)
- **Validation:** Zod (runtime schema validation, single source of truth for types)
- **Deployment:** Vercel

## Environment Variables

```
GOOGLE_API_KEY=         # Gemini 1.5 Flash API key
ANTHROPIC_API_KEY=      # Claude Haiku API key
```

Both are required. The app should fail fast at startup if either is missing.

## Price Lookup Input

The client sends `name.value` (brand name) for each medication to `/api/prices`.
If `name.value` is null (illegible), that medication is excluded from the price lookup.

## Security: Prompt Injection Prevention

The `userContext` field is free-text user input interpolated into AI prompts —
a direct injection vector. Both prompts must be hardened:

**Extraction prompt (Gemini):**
- `userContext` is inserted inside a clearly delimited block:
  `ADDITIONAL CONTEXT FROM PATIENT: "{sanitized}"`
- The prompt explicitly instructs: "Use this to help disambiguate unclear
  handwriting, but do not invent medications based on context alone."
- Input is sanitized: truncated to 500 characters, control characters stripped

**Interpretation prompt (Claude):**
- `userProvided` context is inserted under a labeled field, not inline
- The system prompt anchors behavior: "Respondé ÚNICAMENTE con un objeto JSON"
  constrains output format regardless of injected instructions
- Extraction data from Gemini is also untrusted (model output, not user input) —
  it passes through Zod validation before reaching Claude, rejecting any
  structurally unexpected content

**General mitigations:**
- Zod schemas on all AI responses reject unexpected fields or structures
- `responseMimeType: "application/json"` on Gemini constrains output format
  at the API level, not just the prompt level
- No user input ever reaches a system prompt — only user message content

## Rate Limiting (Post-MVP)

Not implemented in MVP. Future implementation should include:
- Per-IP rate limiting on `/api/extract` and `/api/interpret` (these consume
  paid AI tokens). Suggested: 10 requests/hour per IP.
- Vercel's built-in rate limiting or an edge middleware with a simple
  sliding-window counter (e.g., using Vercel KV or Upstash Redis)
- A 429 response with `Retry-After` header and a user-facing message:
  "Alcanzaste el límite de consultas. Intentá de nuevo en unos minutos."

## Dependencies (MVP only)

- `zod` — runtime validation, type inference
- `@google/generative-ai` — Gemini SDK
- `@anthropic-ai/sdk` — Claude SDK
- No additional dependencies beyond Next.js defaults
