# Recetario MVP Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a web app that reads Argentine electronic prescriptions (PDF/images) via OCR, explains medications on-demand via Groq free tier in Spanish, and shows mock pharmacy prices.

**Architecture:** Single-page Next.js 15 app with three stateless API routes (extract, interpret, prices). Client orchestrates: upload → OCR extract → display raw data → on-demand "Explicame" per medication → prices in parallel. All types defined as Zod schemas with inferred TypeScript types.

**Tech Stack:** Next.js 15 (App Router), TypeScript, Tailwind CSS, Zod, tesseract.js, pdf-parse, groq-sdk

**Updated 2026-03-20:** Pivoted from AI vision (Gemini/Claude) to OCR (Tesseract.js + pdf-parse) for extraction, per Argentina's electronic prescription mandate (Ley 27.553). Interpretation is now on-demand per medication via Groq free tier.

**Spec:** `docs/superpowers/specs/2026-03-20-recetario-design.md`

---

## File Structure

```
/types
  prescription.ts          — Zod schemas + inferred TS types (single source of truth)
/lib
  gemini.ts                — Gemini client, extraction prompt, sanitizeUserContext()
  claude.ts                — Claude client, system/user prompts, buildInterpretationPrompt()
  mock-prices.ts           — Deterministic mock price generator
  api-response.ts          — successResponse() / errorResponse() helpers
/app
  page.tsx                 — Single-page app shell, useReducer state machine
  layout.tsx               — Root layout with metadata
  globals.css              — Tailwind imports
  /api
    /extract/route.ts      — POST handler: validate image, call Gemini, return ExtractionResult
    /interpret/route.ts    — POST handler: validate body, call Claude, return InterpretationResult
    /prices/route.ts       — POST handler: validate drugNames, return mock PriceResult
  /components
    UploadForm.tsx          — Drop zone, file validation, context textarea, submit
    PrescriptionPreview.tsx — Displays uploaded image alongside results
    ExtractionCard.tsx      — One extracted medication with confidence badges
    MedicationCard.tsx      — One Claude explanation card
    PriceComparison.tsx     — Pharmacy price grid per drug
    ConfidenceBadge.tsx     — Reusable green/amber/red badge
    ErrorBanner.tsx         — Reusable error display with retry
.env.local                 — GOOGLE_API_KEY, ANTHROPIC_API_KEY
```

---

## Chunk 1: Project Scaffolding + Shared Types + Utilities

### Task 1: Scaffold Next.js Project

**Files:**
- Create: project root via `create-next-app`
- Create: `.env.local`
- Create: `.gitignore` (auto-generated, add `.env.local` if missing)

- [ ] **Step 1: Create Next.js 15 project**

```bash
cd /Users/tony/Code/playground/prescription2
npx create-next-app@latest . --typescript --tailwind --eslint --app --src=false --import-alias="@/*" --use-pnpm
```

When prompted, accept defaults. This creates the Next.js 15 scaffold with App Router, TypeScript, Tailwind, and ESLint.

- [ ] **Step 2: Install dependencies**

```bash
pnpm install zod @google/generative-ai @anthropic-ai/sdk
```

- [ ] **Step 3: Create .env.local**

Create `/Users/tony/Code/playground/prescription2/.env.local`:

```
GOOGLE_API_KEY=your-gemini-api-key-here
ANTHROPIC_API_KEY=your-anthropic-api-key-here
```

- [ ] **Step 4: Verify project runs**

```bash
pnpm dev
```

Expected: Next.js dev server starts on http://localhost:3000 with the default page.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: scaffold Next.js 15 project with dependencies"
```

---

### Task 2: Shared Zod Schemas and Types

**Files:**
- Create: `types/prescription.ts`

- [ ] **Step 1: Create types directory and prescription.ts**

Create `/Users/tony/Code/playground/prescription2/types/prescription.ts`:

```typescript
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
```

- [ ] **Step 2: Verify TypeScript compilation**

```bash
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add types/prescription.ts
git commit -m "feat: add shared Zod schemas and TypeScript types"
```

---

### Task 3: API Response Helpers

**Files:**
- Create: `lib/api-response.ts`

- [ ] **Step 1: Create api-response.ts**

Create `/Users/tony/Code/playground/prescription2/lib/api-response.ts`:

```typescript
import { NextResponse } from "next/server";

export function successResponse<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

export function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json(
    { success: false, error: { code, message } },
    { status }
  );
}
```

- [ ] **Step 2: Verify TypeScript compilation**

```bash
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add lib/api-response.ts
git commit -m "feat: add API response envelope helpers"
```

---

### Task 4: Gemini Client and Extraction Prompt

**Files:**
- Create: `lib/gemini.ts`

- [ ] **Step 1: Create gemini.ts**

Create `/Users/tony/Code/playground/prescription2/lib/gemini.ts`:

```typescript
import { GoogleGenerativeAI } from "@google/generative-ai";
import { ExtractionResultSchema, MAX_USER_CONTEXT_LENGTH } from "@/types/prescription";
import type { ExtractionResult } from "@/types/prescription";

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY!);

export function sanitizeUserContext(input: string): string {
  // Truncate to max length
  const truncated = input.slice(0, MAX_USER_CONTEXT_LENGTH);
  // Strip control characters (keep printable + common whitespace)
  return truncated.replace(/[^\P{C}\n\t]/gu, "");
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
```

- [ ] **Step 2: Verify TypeScript compilation**

```bash
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add lib/gemini.ts
git commit -m "feat: add Gemini client with extraction prompt and input sanitization"
```

---

### Task 5: Claude Client and Interpretation Prompt

**Files:**
- Create: `lib/claude.ts`

- [ ] **Step 1: Create claude.ts**

Create `/Users/tony/Code/playground/prescription2/lib/claude.ts`:

```typescript
import Anthropic from "@anthropic-ai/sdk";
import { InterpretationResultSchema } from "@/types/prescription";
import type {
  ExtractionResult,
  PrescriptionContext,
  InterpretationResult,
} from "@/types/prescription";

const anthropic = new Anthropic();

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

  const message = await anthropic.messages.create({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 4096,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userPrompt }],
  });

  const textBlock = message.content.find((block) => block.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("No text content in Claude response");
  }

  const parsed = JSON.parse(textBlock.text);
  const validated = InterpretationResultSchema.parse(parsed);
  return validated;
}
```

- [ ] **Step 2: Verify TypeScript compilation**

```bash
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add lib/claude.ts
git commit -m "feat: add Claude client with interpretation prompt in Argentine Spanish"
```

---

### Task 6: Mock Price Generator

**Files:**
- Create: `lib/mock-prices.ts`

- [ ] **Step 1: Create mock-prices.ts**

Create `/Users/tony/Code/playground/prescription2/lib/mock-prices.ts`:

```typescript
import type { DrugPriceComparison, PharmacyName } from "@/types/prescription";

const PHARMACIES: PharmacyName[] = ["Farmacity", "Dr. Ahorro", "Vivo Más"];

/**
 * Simple string hash that produces a deterministic number.
 * Same input always returns the same hash.
 */
function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32-bit integer
  }
  return Math.abs(hash);
}

/**
 * Generate a deterministic mock price for a drug+pharmacy combination.
 * Range: $1,500 – $15,000 ARS.
 */
function mockPrice(drugName: string, pharmacy: string): number {
  const hash = hashString(`${drugName}-${pharmacy}`);
  const min = 1500;
  const max = 15000;
  return min + (hash % (max - min + 1));
}

export function generateMockPrices(drugNames: string[]): DrugPriceComparison[] {
  const now = new Date().toISOString();

  return drugNames.map((drugName) => ({
    drugName,
    prices: PHARMACIES.map((pharmacy) => ({
      pharmacy,
      price: mockPrice(drugName, pharmacy),
      url: null,
      isMockData: true,
    })),
    queriedAt: now,
  }));
}
```

- [ ] **Step 2: Verify TypeScript compilation**

```bash
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add lib/mock-prices.ts
git commit -m "feat: add deterministic mock price generator"
```

---

## Chunk 2: API Routes

### Task 7: Extract API Route

**Files:**
- Create: `app/api/extract/route.ts`

- [ ] **Step 1: Create the extract route**

Create `/Users/tony/Code/playground/prescription2/app/api/extract/route.ts`:

```typescript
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
```

- [ ] **Step 2: Verify TypeScript compilation**

```bash
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add app/api/extract/route.ts
git commit -m "feat: add /api/extract route with file validation and Gemini integration"
```

---

### Task 8: Interpret API Route

**Files:**
- Create: `app/api/interpret/route.ts`

- [ ] **Step 1: Create the interpret route**

Create `/Users/tony/Code/playground/prescription2/app/api/interpret/route.ts`:

```typescript
import { NextRequest } from "next/server";
import { successResponse, errorResponse } from "@/lib/api-response";
import { interpretPrescription } from "@/lib/claude";
import { InterpretRequestSchema } from "@/types/prescription";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Validate request body
    const parseResult = InterpretRequestSchema.safeParse(body);
    if (!parseResult.success) {
      return errorResponse(
        "INVALID_INPUT",
        "Los datos enviados no tienen el formato esperado.",
        400
      );
    }

    const { extraction, context } = parseResult.data;

    // Check non-empty medications
    if (extraction.medications.length === 0) {
      return errorResponse(
        "NO_MEDICATIONS",
        "No se encontraron medicamentos para interpretar.",
        400
      );
    }

    // Call Claude
    const interpretation = await interpretPrescription(extraction, context);

    return successResponse(interpretation);
  } catch (error) {
    console.error("Interpret API error:", error);

    if (error instanceof SyntaxError) {
      return errorResponse(
        "INTERPRETATION_PARSE_ERROR",
        "No se pudo interpretar la respuesta del modelo.",
        502
      );
    }

    if (error instanceof Error && error.name === "ZodError") {
      return errorResponse(
        "INTERPRETATION_PARSE_ERROR",
        "La respuesta del modelo no tiene el formato esperado.",
        502
      );
    }

    return errorResponse(
      "INTERPRETATION_FAILED",
      "Error al generar las explicaciones. Intentá de nuevo.",
      502
    );
  }
}
```

- [ ] **Step 2: Verify TypeScript compilation**

```bash
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add app/api/interpret/route.ts
git commit -m "feat: add /api/interpret route with Zod validation and Claude integration"
```

---

### Task 9: Prices API Route

**Files:**
- Create: `app/api/prices/route.ts`

- [ ] **Step 1: Create the prices route**

Create `/Users/tony/Code/playground/prescription2/app/api/prices/route.ts`:

```typescript
import { NextRequest } from "next/server";
import { successResponse, errorResponse } from "@/lib/api-response";
import { generateMockPrices } from "@/lib/mock-prices";
import { PriceRequestSchema } from "@/types/prescription";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const parseResult = PriceRequestSchema.safeParse(body);
    if (!parseResult.success) {
      return errorResponse(
        "INVALID_INPUT",
        "Se requiere un array de nombres de medicamentos.",
        400
      );
    }

    const { drugNames } = parseResult.data;
    const comparisons = generateMockPrices(drugNames);

    return successResponse({ comparisons });
  } catch (error) {
    console.error("Prices API error:", error);
    return errorResponse(
      "INTERNAL_ERROR",
      "Error al obtener los precios.",
      500
    );
  }
}
```

- [ ] **Step 2: Verify TypeScript compilation**

```bash
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add app/api/prices/route.ts
git commit -m "feat: add /api/prices route with mock price generator"
```

---

## Chunk 3: Frontend Components + Page

### Task 10: ConfidenceBadge Component

**Files:**
- Create: `app/components/ConfidenceBadge.tsx`

- [ ] **Step 1: Create ConfidenceBadge.tsx**

Create `/Users/tony/Code/playground/prescription2/app/components/ConfidenceBadge.tsx`:

```tsx
import type { Confidence } from "@/types/prescription";

const BADGE_STYLES: Record<Confidence, string> = {
  high: "bg-green-900/50 text-green-400 border-green-700",
  medium: "bg-amber-900/50 text-amber-400 border-amber-700",
  low: "bg-red-900/50 text-red-400 border-red-700",
};

const BADGE_LABELS: Record<Confidence, string> = {
  high: "alta confianza",
  medium: "confianza media",
  low: "baja confianza",
};

export function ConfidenceBadge({ confidence }: { confidence: Confidence }) {
  return (
    <span
      className={`inline-block px-2 py-0.5 text-xs rounded border ${BADGE_STYLES[confidence]}`}
    >
      {BADGE_LABELS[confidence]}
    </span>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add app/components/ConfidenceBadge.tsx
git commit -m "feat: add ConfidenceBadge component"
```

---

### Task 11: ErrorBanner Component

**Files:**
- Create: `app/components/ErrorBanner.tsx`

- [ ] **Step 1: Create ErrorBanner.tsx**

Create `/Users/tony/Code/playground/prescription2/app/components/ErrorBanner.tsx`:

```tsx
export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="bg-red-900/30 border border-red-700 rounded-lg p-4 text-red-300">
      <p>{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-2 text-sm underline hover:text-red-200"
        >
          Intentar de nuevo
        </button>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add app/components/ErrorBanner.tsx
git commit -m "feat: add ErrorBanner component"
```

---

### Task 12: UploadForm Component

**Files:**
- Create: `app/components/UploadForm.tsx`

- [ ] **Step 1: Create UploadForm.tsx**

Create `/Users/tony/Code/playground/prescription2/app/components/UploadForm.tsx`:

```tsx
"use client";

import { useCallback, useRef, useState } from "react";
import { ACCEPTED_IMAGE_TYPES, MAX_FILE_SIZE, MAX_USER_CONTEXT_LENGTH } from "@/types/prescription";

interface UploadFormProps {
  onSubmit: (file: File, context: string | null) => void;
  disabled: boolean;
}

export function UploadForm({ onSubmit, disabled }: UploadFormProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [context, setContext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const validateFile = useCallback((f: File): string | null => {
    if (!ACCEPTED_IMAGE_TYPES.includes(f.type as typeof ACCEPTED_IMAGE_TYPES[number])) {
      return "Solo se aceptan imágenes JPEG, PNG o WebP.";
    }
    if (f.size > MAX_FILE_SIZE) {
      return "La imagen no puede superar los 5 MB.";
    }
    return null;
  }, []);

  const handleFile = useCallback(
    (f: File) => {
      const validationError = validateFile(f);
      if (validationError) {
        setError(validationError);
        setFile(null);
        setPreview(null);
        return;
      }
      setError(null);
      setFile(f);
      setPreview(URL.createObjectURL(f));
    },
    [validateFile]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const dropped = e.dataTransfer.files[0];
      if (dropped) handleFile(dropped);
    },
    [handleFile]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    onSubmit(file, context.trim() || null);
  };

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-lg mx-auto space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold mb-1">Recetario</h1>
        <p className="text-gray-400 text-sm">
          Subí una foto de tu receta médica y te explicamos qué dice
        </p>
      </div>

      {/* Drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
          isDragging
            ? "border-blue-500 bg-blue-500/10"
            : "border-gray-600 hover:border-gray-400 bg-gray-900/50"
        }`}
      >
        {preview ? (
          <img
            src={preview}
            alt="Vista previa de la receta"
            className="max-h-48 mx-auto rounded"
          />
        ) : (
          <>
            <div className="text-3xl mb-2">+</div>
            <p className="text-gray-300">
              Arrastrá tu receta acá o tocá para seleccionar
            </p>
            <p className="text-gray-500 text-xs mt-1">
              JPEG, PNG o WebP · Máximo 5 MB
            </p>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(",")}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
          className="hidden"
        />
      </div>

      {error && (
        <p className="text-red-400 text-sm">{error}</p>
      )}

      {/* Context field */}
      <div>
        <label className="block text-gray-400 text-sm mb-1">
          Contexto adicional (opcional)
        </label>
        <textarea
          value={context}
          onChange={(e) => setContext(e.target.value)}
          maxLength={MAX_USER_CONTEXT_LENGTH}
          placeholder='Ej: "receta de mi cardiólogo", "es para mi mamá de 70 años"'
          rows={2}
          className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-gray-500 resize-none"
        />
        <p className="text-gray-600 text-xs text-right mt-0.5">
          {context.length}/{MAX_USER_CONTEXT_LENGTH}
        </p>
      </div>

      {/* Submit */}
      <button
        type="submit"
        disabled={!file || disabled}
        className="w-full py-3 rounded-lg font-medium transition-colors bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:text-gray-500 disabled:cursor-not-allowed"
      >
        {disabled ? "Analizando..." : "Analizar receta"}
      </button>
    </form>
  );
}
```

- [ ] **Step 2: Verify TypeScript compilation**

```bash
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add app/components/UploadForm.tsx
git commit -m "feat: add UploadForm component with drag-and-drop and validation"
```

---

### Task 13: PrescriptionPreview Component

**Files:**
- Create: `app/components/PrescriptionPreview.tsx`

- [ ] **Step 1: Create PrescriptionPreview.tsx**

Create `/Users/tony/Code/playground/prescription2/app/components/PrescriptionPreview.tsx`:

```tsx
export function PrescriptionPreview({ src }: { src: string }) {
  return (
    <div className="bg-gray-900 border border-gray-700 rounded-lg p-3">
      <p className="text-gray-400 text-xs mb-2">Receta original</p>
      <img
        src={src}
        alt="Receta médica subida"
        className="w-full rounded max-h-64 object-contain"
      />
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add app/components/PrescriptionPreview.tsx
git commit -m "feat: add PrescriptionPreview component"
```

---

### Task 14: ExtractionCard Component

**Files:**
- Create: `app/components/ExtractionCard.tsx`

- [ ] **Step 1: Create ExtractionCard.tsx**

Create `/Users/tony/Code/playground/prescription2/app/components/ExtractionCard.tsx`:

```tsx
import type { ExtractedMedication } from "@/types/prescription";
import { ConfidenceBadge } from "./ConfidenceBadge";

function FieldDisplay({
  label,
  field,
}: {
  label: string;
  field: { value: string | null; confidence: "high" | "medium" | "low" };
}) {
  if (field.value === null && field.confidence === "low") {
    return (
      <span className="text-amber-400 text-sm">
        {label}: <em>ilegible</em>
      </span>
    );
  }
  if (field.value === null) return null;

  return (
    <span className="text-gray-300 text-sm">
      {label}: {field.value}
      {field.confidence !== "high" && (
        <span className="ml-1">
          <ConfidenceBadge confidence={field.confidence} />
        </span>
      )}
    </span>
  );
}

export function ExtractionCard({
  medication,
}: {
  medication: ExtractedMedication;
}) {
  // Determine worst confidence for border color
  const allConfidences = [
    medication.name.confidence,
    medication.dose.confidence,
    medication.frequency.confidence,
  ];
  const hasLow = allConfidences.includes("low");
  const hasMedium = allConfidences.includes("medium");
  const borderColor = hasLow
    ? "border-red-500"
    : hasMedium
      ? "border-amber-500"
      : "border-green-500";

  return (
    <div className={`bg-gray-900 rounded-lg p-4 border-l-4 ${borderColor}`}>
      <div className="font-semibold text-lg">
        {medication.name.value ?? "Nombre ilegible"}
        {medication.genericName.value && (
          <span className="text-gray-400 text-sm font-normal ml-2">
            ({medication.genericName.value})
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2">
        <FieldDisplay label="Dosis" field={medication.dose} />
        <FieldDisplay label="Frecuencia" field={medication.frequency} />
        <FieldDisplay label="Duración" field={medication.duration} />
        <FieldDisplay label="Vía" field={medication.route} />
      </div>

      {medication.specialInstructions.value && (
        <p className="text-gray-400 text-sm mt-2 italic">
          {medication.specialInstructions.value}
        </p>
      )}

      {medication.isControlledSubstance && (
        <div className="mt-2 bg-red-900/30 border border-red-700 rounded px-2 py-1 text-red-400 text-xs">
          Sustancia controlada — requiere receta especial
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compilation**

```bash
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add app/components/ExtractionCard.tsx
git commit -m "feat: add ExtractionCard component with confidence display"
```

---

### Task 15: MedicationCard Component

**Files:**
- Create: `app/components/MedicationCard.tsx`

- [ ] **Step 1: Create MedicationCard.tsx**

Create `/Users/tony/Code/playground/prescription2/app/components/MedicationCard.tsx`:

```tsx
import type { MedicationCard as MedicationCardType } from "@/types/prescription";

export function MedicationCard({ card }: { card: MedicationCardType }) {
  return (
    <div className="bg-gray-900 rounded-lg p-4 space-y-3">
      <h3 className="font-semibold text-lg">{card.name}</h3>

      {card.confidenceWarning && (
        <div className="bg-amber-900/30 border border-amber-700 rounded-lg p-3 text-amber-400 text-sm">
          {card.confidenceWarning}
        </div>
      )}

      <div className="space-y-2 text-sm text-gray-300">
        <p>
          <strong className="text-gray-100">¿Para qué es?</strong>{" "}
          {card.purpose}
        </p>
        <p>
          <strong className="text-gray-100">¿Cómo tomarlo?</strong>{" "}
          {card.howToTake}
        </p>
        <p>
          <strong className="text-gray-100">Efectos secundarios:</strong>{" "}
          {card.sideEffects}
        </p>
      </div>

      <p className="text-gray-500 text-xs border-t border-gray-800 pt-2">
        {card.disclaimer}
      </p>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add app/components/MedicationCard.tsx
git commit -m "feat: add MedicationCard component for interpretation display"
```

---

### Task 16: PriceComparison Component

**Files:**
- Create: `app/components/PriceComparison.tsx`

- [ ] **Step 1: Create PriceComparison.tsx**

Create `/Users/tony/Code/playground/prescription2/app/components/PriceComparison.tsx`:

```tsx
import type { PriceResult } from "@/types/prescription";

function formatPrice(price: number): string {
  return price.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
  });
}

export function PriceComparison({ data }: { data: PriceResult }) {
  return (
    <div className="space-y-4">
      <h3 className="text-gray-400 text-sm">Comparación de precios</h3>

      {data.comparisons.map((comparison) => {
        const validPrices = comparison.prices.filter((p) => p.price !== null);
        const minPrice = validPrices.length
          ? Math.min(...validPrices.map((p) => p.price!))
          : null;

        return (
          <div
            key={comparison.drugName}
            className="bg-gray-900 rounded-lg p-4"
          >
            <h4 className="font-semibold mb-3">{comparison.drugName}</h4>
            <div className="grid grid-cols-3 gap-3">
              {comparison.prices.map((pharmacyPrice) => (
                <div
                  key={pharmacyPrice.pharmacy}
                  className="bg-gray-800 rounded-lg p-3 text-center"
                >
                  <div className="text-gray-400 text-xs">
                    {pharmacyPrice.pharmacy}
                  </div>
                  <div
                    className={`text-xl font-bold mt-1 ${
                      pharmacyPrice.price === minPrice
                        ? "text-green-400"
                        : "text-gray-200"
                    }`}
                  >
                    {pharmacyPrice.price !== null
                      ? formatPrice(pharmacyPrice.price)
                      : "—"}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}

      <div className="bg-amber-900/30 border border-amber-700 rounded-lg p-3 text-amber-400 text-xs">
        Datos de demostración — los precios reales pueden variar. Consultado:{" "}
        {data.comparisons[0]?.queriedAt
          ? new Date(data.comparisons[0].queriedAt).toLocaleString("es-AR")
          : "—"}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compilation**

```bash
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add app/components/PriceComparison.tsx
git commit -m "feat: add PriceComparison component with lowest-price highlight"
```

---

### Task 17: Main Page — State Machine and Pipeline Orchestration

This is the core task. The page wires everything together with a `useReducer`
state machine that drives the two-phase progressive reveal.

**Files:**
- Modify: `app/page.tsx` (replace default Next.js content)
- Modify: `app/layout.tsx` (update metadata)

- [ ] **Step 1: Update layout.tsx metadata**

Replace the content of `/Users/tony/Code/playground/prescription2/app/layout.tsx` metadata section:

```tsx
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Recetario — Leé tu receta médica",
  description:
    "Subí una foto de tu receta médica y te explicamos qué dice cada medicamento en español simple.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-gray-950 text-gray-100 min-h-screen`}
      >
        {children}
      </body>
    </html>
  );
}
```

- [ ] **Step 2: Create the main page with state machine**

Replace `/Users/tony/Code/playground/prescription2/app/page.tsx` with:

```tsx
"use client";

import { useReducer } from "react";
import { UploadForm } from "./components/UploadForm";
import { PrescriptionPreview } from "./components/PrescriptionPreview";
import { ExtractionCard } from "./components/ExtractionCard";
import { MedicationCard } from "./components/MedicationCard";
import { PriceComparison } from "./components/PriceComparison";
import { ErrorBanner } from "./components/ErrorBanner";
import type {
  ExtractionResult,
  InterpretationResult,
  PriceResult,
} from "@/types/prescription";

// --- State Machine Types ---

type AppState =
  | { phase: "idle" }
  | { phase: "extracting"; preview: string; context: string | null }
  | {
      phase: "extracted";
      extraction: ExtractionResult;
      preview: string;
      context: string | null;
    }
  | {
      phase: "interpreting";
      extraction: ExtractionResult;
      preview: string;
    }
  | {
      phase: "complete";
      extraction: ExtractionResult;
      interpretation: InterpretationResult;
      preview: string;
    }
  | { phase: "extractionError"; error: string }
  | {
      phase: "interpretError";
      extraction: ExtractionResult;
      error: string;
      preview: string;
    };

type PriceState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "loaded"; data: PriceResult }
  | { status: "error" };

type AppAction =
  | { type: "START_EXTRACTION"; preview: string; context: string | null }
  | { type: "EXTRACTION_SUCCESS"; extraction: ExtractionResult }
  | { type: "EXTRACTION_ERROR"; error: string }
  | { type: "START_INTERPRETATION" }
  | { type: "INTERPRETATION_SUCCESS"; interpretation: InterpretationResult }
  | { type: "INTERPRETATION_ERROR"; error: string }
  | { type: "RESET" };

type PriceAction =
  | { type: "START_PRICES" }
  | { type: "PRICES_SUCCESS"; data: PriceResult }
  | { type: "PRICES_ERROR" }
  | { type: "RESET" };

function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "START_EXTRACTION":
      return {
        phase: "extracting",
        preview: action.preview,
        context: action.context,
      };
    case "EXTRACTION_SUCCESS":
      if (state.phase !== "extracting") return state;
      return {
        phase: "extracted",
        extraction: action.extraction,
        preview: state.preview,
        context: state.context,
      };
    case "EXTRACTION_ERROR":
      return { phase: "extractionError", error: action.error };
    case "START_INTERPRETATION":
      if (state.phase !== "extracted") return state;
      return {
        phase: "interpreting",
        extraction: state.extraction,
        preview: state.preview,
      };
    case "INTERPRETATION_SUCCESS":
      if (state.phase !== "interpreting") return state;
      return {
        phase: "complete",
        extraction: state.extraction,
        interpretation: action.interpretation,
        preview: state.preview,
      };
    case "INTERPRETATION_ERROR":
      if (state.phase !== "interpreting") return state;
      return {
        phase: "interpretError",
        extraction: state.extraction,
        error: action.error,
        preview: state.preview,
      };
    case "RESET":
      return { phase: "idle" };
    default:
      return state;
  }
}

function priceReducer(state: PriceState, action: PriceAction): PriceState {
  switch (action.type) {
    case "START_PRICES":
      return { status: "loading" };
    case "PRICES_SUCCESS":
      return { status: "loaded", data: action.data };
    case "PRICES_ERROR":
      return { status: "error" };
    case "RESET":
      return { status: "idle" };
    default:
      return state;
  }
}

// --- API Helpers ---

async function callExtract(file: File, context: string | null) {
  const formData = new FormData();
  formData.append("file", file);
  if (context) formData.append("userContext", context);

  const res = await fetch("/api/extract", { method: "POST", body: formData });
  const json = await res.json();
  if (!json.success) throw new Error(json.error?.message ?? "Error de extracción");
  return json.data as ExtractionResult;
}

async function callInterpret(
  extraction: ExtractionResult,
  context: string | null
) {
  const res = await fetch("/api/interpret", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      extraction,
      context: {
        userProvided: context,
        detectedSpecialty: extraction.detectedSpecialty,
        detectedInstitution: extraction.detectedInstitution,
      },
    }),
  });
  const json = await res.json();
  if (!json.success) throw new Error(json.error?.message ?? "Error de interpretación");
  return json.data as InterpretationResult;
}

async function callPrices(drugNames: string[]) {
  const res = await fetch("/api/prices", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ drugNames }),
  });
  const json = await res.json();
  if (!json.success) throw new Error(json.error?.message ?? "Error de precios");
  return json.data as PriceResult;
}

// --- Page Component ---

export default function Home() {
  const [state, dispatch] = useReducer(appReducer, { phase: "idle" });
  const [priceState, priceDispatch] = useReducer(priceReducer, {
    status: "idle",
  });

  const handleSubmit = async (file: File, context: string | null) => {
    const preview = URL.createObjectURL(file);
    dispatch({ type: "START_EXTRACTION", preview, context });

    try {
      // Step 1: Extract
      const extraction = await callExtract(file, context);
      dispatch({ type: "EXTRACTION_SUCCESS", extraction });

      // Step 2: Interpret + Prices in parallel
      const drugNames = extraction.medications
        .map((m) => m.name.value)
        .filter((name): name is string => name !== null);

      // Transition to interpreting phase
      dispatch({ type: "START_INTERPRETATION" });

      // Fire interpretation
      callInterpret(extraction, context)
        .then((interpretation) =>
          dispatch({ type: "INTERPRETATION_SUCCESS", interpretation })
        )
        .catch((err) =>
          dispatch({
            type: "INTERPRETATION_ERROR",
            error: err.message,
          })
        );

      // Fire prices in parallel
      if (drugNames.length > 0) {
        priceDispatch({ type: "START_PRICES" });
        callPrices(drugNames)
          .then((data) => priceDispatch({ type: "PRICES_SUCCESS", data }))
          .catch(() => priceDispatch({ type: "PRICES_ERROR" }));
      }
    } catch (err) {
      dispatch({
        type: "EXTRACTION_ERROR",
        error: err instanceof Error ? err.message : "Error desconocido",
      });
    }
  };

  const handleReset = () => {
    // Revoke object URL to prevent memory leak
    if (
      state.phase !== "idle" &&
      state.phase !== "extractionError" &&
      state.preview
    ) {
      URL.revokeObjectURL(state.preview);
    }
    dispatch({ type: "RESET" });
    priceDispatch({ type: "RESET" });
  };

  return (
    <main className="max-w-2xl mx-auto px-4 py-12">
      {/* Upload Phase */}
      {state.phase === "idle" && (
        <UploadForm onSubmit={handleSubmit} disabled={false} />
      )}

      {/* Extracting */}
      {state.phase === "extracting" && (
        <div className="space-y-6">
          <PrescriptionPreview src={state.preview} />
          <div className="text-center text-gray-400 animate-pulse">
            Leyendo la receta...
          </div>
        </div>
      )}

      {/* Extraction Error */}
      {state.phase === "extractionError" && (
        <div className="space-y-4">
          <ErrorBanner
            message={state.error}
            onRetry={handleReset}
          />
        </div>
      )}

      {/* Extracted / Interpreting / Complete / InterpretError */}
      {(state.phase === "extracted" ||
        state.phase === "interpreting" ||
        state.phase === "complete" ||
        state.phase === "interpretError") && (
        <div className="space-y-6">
          <PrescriptionPreview src={state.preview} />

          {/* Phase 1: Extraction results */}
          <div>
            <h2 className="text-gray-400 text-sm mb-3">
              Datos extraídos de la receta
            </h2>
            <div className="space-y-3">
              {state.extraction.medications.map((med, i) => (
                <ExtractionCard key={i} medication={med} />
              ))}
            </div>

            {state.extraction.rawPrescriptionNotes && (
              <p className="text-gray-400 text-sm mt-3 italic">
                Notas: {state.extraction.rawPrescriptionNotes}
              </p>
            )}
          </div>

          {/* Phase 2: Loading interpretation */}
          {state.phase === "interpreting" && (
            <div className="bg-gray-900 rounded-lg p-4 text-center text-gray-500 animate-pulse">
              Generando explicaciones...
            </div>
          )}

          {/* Phase 2: Interpretation results */}
          {state.phase === "complete" && (
            <div>
              <h2 className="text-gray-400 text-sm mb-3">
                Explicación de tus medicamentos
              </h2>
              <div className="space-y-3">
                {state.interpretation.cards.map((card, i) => (
                  <MedicationCard key={i} card={card} />
                ))}
              </div>
            </div>
          )}

          {/* Phase 2: Interpretation error */}
          {state.phase === "interpretError" && (
            <ErrorBanner message={state.error} />
          )}

          {/* Prices */}
          {priceState.status === "loading" && (
            <div className="text-gray-500 text-sm animate-pulse">
              Buscando precios...
            </div>
          )}
          {priceState.status === "loaded" && (
            <PriceComparison data={priceState.data} />
          )}
          {priceState.status === "error" && (
            <p className="text-gray-500 text-sm">
              No se pudieron obtener precios en este momento.
            </p>
          )}

          {/* Reset button */}
          <button
            onClick={handleReset}
            className="w-full py-2 text-sm text-gray-400 hover:text-gray-200 border border-gray-700 rounded-lg"
          >
            Analizar otra receta
          </button>
        </div>
      )}
    </main>
  );
}
```

- [ ] **Step 3: Verify the app builds**

```bash
pnpm build
```

Expected: build succeeds with no TypeScript errors.

- [ ] **Step 4: Manual smoke test**

```bash
pnpm dev
```

Open http://localhost:3000 in a browser. Verify:
1. Upload form renders with drop zone, context field, and disabled button
2. Selecting an image enables the button and shows a preview
3. Submitting triggers the extraction flow (will fail without valid API keys — that's expected)

- [ ] **Step 5: Commit**

```bash
git add app/page.tsx app/layout.tsx
git commit -m "feat: add main page with state machine and pipeline orchestration"
```

---

### Task 18: Clean Up Default Files

**Files:**
- Delete: `app/page.module.css` (if exists, default Next.js file)
- Modify: `app/globals.css` (ensure only Tailwind directives remain)

- [ ] **Step 1: Clean up default CSS**

Remove any default Next.js styling that may conflict. Ensure `app/globals.css` contains only the Tailwind v4 import:

```css
@import "tailwindcss";
```

Delete `app/page.module.css` if it exists.

- [ ] **Step 2: Verify build**

```bash
pnpm build
```

Expected: build succeeds.

- [ ] **Step 3: Commit**

```bash
git add app/globals.css
git rm app/page.module.css 2>/dev/null; true
git commit -m "chore: remove default Next.js boilerplate styles"
```

---

### Task 19: Add .gitignore Entry for .superpowers

**Files:**
- Modify: `.gitignore`

- [ ] **Step 1: Add .superpowers to .gitignore**

Append to `.gitignore`:

```
# Superpowers brainstorm sessions
.superpowers/
```

- [ ] **Step 2: Commit**

```bash
git add .gitignore
git commit -m "chore: ignore .superpowers directory"
```
