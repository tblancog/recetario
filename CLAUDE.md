# Recetario — Medical Prescription Reader

## Project overview

A web app that lets Argentine patients photograph or upload a handwritten medical
prescription and receive a plain-Spanish explanation of each medication, plus a
live price comparison across major Argentine pharmacies.

The handwritten recognition case is the core value. Typed or PDF prescriptions
are already readable — this tool exists for the rushed, illegible doctor's
handwriting that patients can't decipher.

## Architecture

Two-step AI pipeline, kept intentionally separate so each model can be swapped
independently:

1. **Extraction** — vision model reads the raw image and returns structured JSON
   (drug names, doses, frequency, special instructions, confidence per field).
2. **Interpretation** — language model receives that JSON and returns a
   patient-friendly explanation card in Spanish, including uncertainty callouts.

Price comparison is a third, independent step that runs in parallel after
extraction.

## Tech stack

- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS
- **Extraction model**: Google Gemini 1.5 Flash (vision, cheap, generous free tier)
- **Interpretation model**: Claude claude-haiku-4-5-20251001 (fast, cheap, Spanish quality)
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
    /extract        POST — receives image, calls Gemini, returns raw extraction JSON
    /interpret      POST — receives extraction JSON, calls Claude, returns explanation cards
    /prices         POST — receives drug names[], returns price comparison data
  /upload           Upload screen (page.tsx)
  /results          Results screen (page.tsx + components)
/lib
  /gemini.ts        Gemini client and extraction prompt
  /claude.ts        Claude client and interpretation prompt
  /scraper.ts       Pharmacy price scraping logic
/types
  /prescription.ts  Shared TypeScript types for extraction and interpretation
```

## Prompt files

The AI prompts live in `/lib/gemini.ts` and `/lib/claude.ts` as exported constants,
not inline strings. This makes them easy to find, version, and iterate on without
touching API logic.

## Code style

- Prefer `async/await` over `.then()` chains.
- All API routes must handle errors explicitly and return typed error responses.
- No `any` types. Use the shared types from `/types/prescription.ts`.
- Confidence warnings in the UI use amber colour. Low-confidence = visible badge,
  not a tooltip.
