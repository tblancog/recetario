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

## Shared Types (`/types/prescription.ts`)

```typescript
type Confidence = "high" | "medium" | "low";

interface ConfidenceField<T> {
  value: T | null;
  confidence: Confidence;
}

interface ExtractedMedication {
  name: ConfidenceField<string>;
  genericName: ConfidenceField<string>;
  dose: ConfidenceField<string>;
  frequency: ConfidenceField<string>;
  duration: ConfidenceField<string>;
  route: ConfidenceField<string>;
  specialInstructions: ConfidenceField<string>;
  isControlledSubstance: boolean;
}

interface ExtractionResult {
  medications: ExtractedMedication[];
  rawPrescriptionNotes: string | null;
  detectedSpecialty: string | null;
  detectedInstitution: string | null;
}

interface PrescriptionContext {
  userProvided: string | null;
  detectedSpecialty: string | null;
  detectedInstitution: string | null;
}

interface MedicationCard {
  name: string;
  purpose: string;
  howToTake: string;
  sideEffects: string;
  confidenceWarning: string | null;
  disclaimer: string;
}

interface InterpretationResult {
  cards: MedicationCard[];
}

interface PharmacyPrice {
  pharmacy: "Farmacity" | "Dr. Ahorro" | "Vivo Más";
  price: number | null;
  url: string | null;
  isMockData: boolean;
}

interface DrugPriceComparison {
  drugName: string;
  prices: PharmacyPrice[];
  queriedAt: string;
}

interface PriceResult {
  comparisons: DrugPriceComparison[];
}
```

## API Route: `/api/extract` (POST)

Receives image as `multipart/form-data` with optional `userContext` string field.

**Flow:**
1. Validate file type (JPEG/PNG/WebP) and size (≤5 MB)
2. Convert image to base64
3. Send to Gemini 1.5 Flash with extraction prompt
4. Parse and validate JSON response
5. Return `ExtractionResult`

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

Respond with ONLY valid JSON matching this exact structure, no markdown fences, no preamble:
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

**Error responses:** 400 (invalid file), 502 (Gemini error), 500 (server error)

## API Route: `/api/interpret` (POST)

Receives `ExtractionResult` + `PrescriptionContext` as JSON body.

**Flow:**
1. Validate incoming JSON
2. Build Claude prompt with extraction data + merged context
3. Call Claude Haiku
4. Parse and return `InterpretationResult`

**System prompt:**

```
Sos un asistente médico informativo para pacientes argentinos. Tu tarea es explicar medicamentos recetados en español argentino claro y simple.

REGLAS:
- Usá español argentino (voseo, terminología local).
- Respondé ÚNICAMENTE con un array JSON válido, sin markdown ni preámbulo.
- Generá una tarjeta de explicación por cada medicamento.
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

**Error responses:** 400 (invalid input), 502 (Claude error), 500 (server error)

## API Route: `/api/prices` (POST)

Receives `{ drugNames: string[] }` as JSON body.

**Flow (MVP — mock only):**
1. Validate input
2. Generate deterministic mock prices per drug name across three pharmacies
3. Return `PriceResult` with `isMockData: true` on every entry

Mock prices use a hash of the drug name to seed a range of $1,500–$15,000 ARS.
Same drug name always returns the same mock price within a session.

**Error responses:** 400 (missing drugNames), 500 (server error)

## Frontend Screens

### Screen 1: Upload (`/upload`)

- Drag-and-drop zone displaying accepted formats and 5 MB limit
- Optional text field: "Contexto adicional" with placeholder examples
- "Analizar receta" button disabled until file is selected
- Client-side validation: file type, file size, shows inline error if invalid

### Screen 2: Results (`/results`)

Two-phase progressive reveal:

**Phase 1 — Extraction (appears when Gemini responds):**
- One `ExtractionCard` per medication showing name, dose, frequency, duration, route
- Confidence badges: green (high), amber (medium/low)
- Null fields shown as "ilegible" in amber
- Controlled substance flag shown as a distinct warning
- Loader below: "Generando explicaciones..."

**Phase 2 — Interpretation (appears when Claude responds):**
- Loader replaced by `MedicationCard` components
- Each card: plain-language name, purpose, how to take, side effects
- Amber confidence warning box (inline, prominent) when any source field was medium/low
- Standard disclaimer at bottom of every card
- "Ver comparación de precios" button at bottom

### Screen 3: Price Comparison (expanded section below results)

- Expands below results on the same page (not a separate route)
- One row per drug with three pharmacy price columns
- Lowest price highlighted in green
- Mock data disclaimer with timestamp at bottom

### Components

| Component | Purpose |
|---|---|
| `UploadForm` | Drop zone + context input + submit button |
| `ExtractionCard` | Displays one extracted medication with confidence badges |
| `MedicationCard` | Displays one Claude explanation card |
| `PriceComparison` | Grid of pharmacy prices per drug |
| `ConfidenceBadge` | Reusable green/amber badge |
| `Disclaimer` | Standard disclaimer block |

## Error Handling

| Scenario | User sees |
|---|---|
| Invalid file type/size | Inline error (client-side, no API call) |
| Gemini can't read image | "No pudimos leer esta receta. Probá con una foto más nítida." + retry |
| Gemini API down | "El servicio no está disponible. Intentá de nuevo en unos minutos." |
| All fields low confidence | Banner warning + interpretation still runs with confidence warnings |
| Claude API error | Phase 1 stays visible, Phase 2 shows error message |
| Claude unparseable response | Same as Claude API error |
| Price generation fails | "No se pudieron obtener precios." — results remain usable |

Each pipeline step degrades independently. Extraction failure blocks everything.
Interpretation or price failure still leaves the user with partial value.

## Tech Stack

- **Framework:** Next.js 15 (App Router), TypeScript, Tailwind CSS
- **Extraction:** Google Gemini 1.5 Flash (vision API)
- **Interpretation:** Claude Haiku (`claude-haiku-4-5-20251001`)
- **Prices:** Mock data generator (MVP)
- **Deployment:** Vercel

## Dependencies (MVP only)

- `@google/generative-ai` — Gemini SDK
- `@anthropic-ai/sdk` — Claude SDK
- No additional dependencies beyond Next.js defaults
