# Recetario — Medical Prescription Reader

## Project overview

A web app that lets Argentine patients upload an electronic medical prescription
(PDF or image) and receive a plain-Spanish explanation of each medication, plus a
live price comparison across major Argentine pharmacies.

Argentina mandates electronic prescriptions (Ley 27.553). Prescriptions are typed,
structured documents with standardized fields. The app uses OCR to extract text
and a regex parser to identify medications.

## Architecture

Two-step pipeline:

1. **Extraction** — OCR reads the uploaded file (Tesseract.js for images, pdf-parse
   for PDFs) and a regex parser converts the raw text into structured JSON
   (drug names, doses, frequency, special instructions, confidence per field).
2. **Interpretation** — on-demand per medication. When the user clicks "Explicame",
   a language model (Groq free tier) generates a patient-friendly explanation card
   in Spanish. This is a one-shot action per medication.

Price comparison is a third, independent step that runs in parallel after
extraction.

## Tech stack

- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS
- **Extraction**: Tesseract.js (OCR for images) + pdf-parse (text extraction for PDFs)
- **Text parsing**: Regex-based parser for Argentine electronic prescription format
- **Interpretation model**: Groq — `llama-3.3-70b-versatile` (on-demand, free tier)
- **Price scraping**: Playwright or Cheerio against Farmacity / Dr. Ahorro / Vivo Más
- **Deployment**: Vercel

## Key constraints

- All user-facing copy must be in Spanish (Argentina locale).
- Every medication output card must include a disclaimer: this is an informational
  tool, not medical advice. Confirm all information with your pharmacist or doctor.
- The extraction step must always return a `confidence` field per medication entry
  (values: `high` | `medium` | `low`). Low-confidence fields must surface a
  visible warning in the UI — never silently present uncertain data as fact.
- Price data must show a timestamp and a "prices may vary" note. Never present
  scraped prices as guaranteed.
- No user accounts or stored prescription images in the MVP. Each session is
  stateless — images are processed in memory and never persisted.
- Keep the MVP to three screens: Upload → Results → (optional) Price comparison.
  Do not add registration, history, or drug interaction features until v2.

## File structure conventions

```
/app
  /api
    /extract        POST — receives file, runs OCR/PDF parse, returns raw extraction JSON
    /interpret      POST — receives extraction JSON, calls Groq, returns explanation cards
    /prices         POST — receives drug names[], returns price comparison data
  page.tsx          Single-page app with state machine
  /components       UI components (UploadForm, ExtractionCard, MedicationCard, etc.)
/lib
  /ocr.ts           Tesseract.js + pdf-parse OCR module
  /parser.ts        Regex-based prescription text parser
  /claude.ts        Groq client and interpretation prompt
  /scraper.ts       Pharmacy price scraping logic
/types
  /prescription.ts  Shared TypeScript types for extraction and interpretation
```

## Prompt files

The AI interpretation prompt lives in `/lib/claude.ts` as an exported constant,
not an inline string. This makes it easy to find, version, and iterate on without
touching API logic.

## Code style

- Prefer `async/await` over `.then()` chains.
- All API routes must handle errors explicitly and return typed error responses.
- No `any` types. Use the shared types from `/types/prescription.ts`.
- Confidence warnings in the UI use amber colour. Low-confidence = visible badge,
  not a tooltip.
