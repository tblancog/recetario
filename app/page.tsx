"use client";

import { useReducer } from "react";
import { UploadForm } from "./components/UploadForm";
import { PrescriptionPreview } from "./components/PrescriptionPreview";
import { ExtractionCard } from "./components/ExtractionCard";
import { PriceComparison } from "./components/PriceComparison";
import { ErrorBanner } from "./components/ErrorBanner";
import type {
  ExtractionResult,
  MedicationCard,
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
      explanations: Record<number, MedicationCard>;
      explaining: Record<number, boolean>;
    }
  | { phase: "extractionError"; error: string };

type PriceState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "loaded"; data: PriceResult }
  | { status: "error" };

type AppAction =
  | { type: "START_EXTRACTION"; preview: string; context: string | null }
  | { type: "EXTRACTION_SUCCESS"; extraction: ExtractionResult }
  | { type: "EXTRACTION_ERROR"; error: string }
  | { type: "START_EXPLAIN"; index: number }
  | { type: "EXPLAIN_SUCCESS"; index: number; card: MedicationCard }
  | { type: "EXPLAIN_ERROR"; index: number }
  | { type: "RESET" };

type PriceAction =
  | { type: "START_PRICES" }
  | { type: "PRICES_SUCCESS"; data: PriceResult }
  | { type: "PRICES_ERROR" }
  | { type: "RESET" };

function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "START_EXTRACTION":
      return { phase: "extracting", preview: action.preview, context: action.context };
    case "EXTRACTION_SUCCESS":
      if (state.phase !== "extracting") return state;
      return {
        phase: "extracted",
        extraction: action.extraction,
        preview: state.preview,
        context: state.context,
        explanations: {},
        explaining: {},
      };
    case "EXTRACTION_ERROR":
      return { phase: "extractionError", error: action.error };
    case "START_EXPLAIN":
      if (state.phase !== "extracted") return state;
      return { ...state, explaining: { ...state.explaining, [action.index]: true } };
    case "EXPLAIN_SUCCESS":
      if (state.phase !== "extracted") return state;
      return {
        ...state,
        explanations: { ...state.explanations, [action.index]: action.card },
        explaining: { ...state.explaining, [action.index]: false },
      };
    case "EXPLAIN_ERROR":
      if (state.phase !== "extracted") return state;
      return { ...state, explaining: { ...state.explaining, [action.index]: false } };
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

async function callInterpretSingle(
  extraction: ExtractionResult,
  medicationIndex: number,
  context: string | null
) {
  const medication = extraction.medications[medicationIndex];
  const singleExtraction: ExtractionResult = {
    medications: [medication],
    rawPrescriptionNotes: extraction.rawPrescriptionNotes,
    detectedSpecialty: extraction.detectedSpecialty,
    detectedInstitution: extraction.detectedInstitution,
  };
  const res = await fetch("/api/interpret", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      extraction: singleExtraction,
      context: {
        userProvided: context,
        detectedSpecialty: extraction.detectedSpecialty,
        detectedInstitution: extraction.detectedInstitution,
      },
    }),
  });
  const json = await res.json();
  if (!json.success) throw new Error(json.error?.message ?? "Error de interpretación");
  return json.data.cards[0] as MedicationCard;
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

function ResultsHeader({ onReset }: { onReset: () => void }) {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
      <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M12 5v14M5 12h14" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>
          <span className="font-bold text-slate-900 tracking-tight">Recetario</span>
        </div>
        <button
          onClick={onReset}
          className="text-sm text-slate-500 hover:text-blue-600 font-medium transition-colors cursor-pointer"
        >
          Nueva receta
        </button>
      </div>
    </header>
  );
}

function SkeletonCard() {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden animate-pulse">
      <div className="h-1 bg-slate-200 w-full" />
      <div className="p-6 space-y-4">
        <div className="h-7 w-2/5 bg-slate-200 rounded-lg" />
        <div className="h-4 w-1/3 bg-slate-100 rounded-lg" />
        <div className="flex gap-2">
          <div className="h-7 w-20 bg-slate-100 rounded-lg" />
          <div className="h-7 w-28 bg-slate-100 rounded-lg" />
          <div className="h-7 w-16 bg-slate-100 rounded-lg" />
        </div>
        <div className="h-11 bg-slate-100 rounded-xl mt-2" />
      </div>
    </div>
  );
}

export default function Home() {
  const [state, dispatch] = useReducer(appReducer, { phase: "idle" });
  const [priceState, priceDispatch] = useReducer(priceReducer, { status: "idle" });

  const handleSubmit = async (file: File, context: string | null) => {
    const preview = URL.createObjectURL(file);
    dispatch({ type: "START_EXTRACTION", preview, context });

    try {
      const extraction = await callExtract(file, context);
      dispatch({ type: "EXTRACTION_SUCCESS", extraction });

      const drugNames = extraction.medications
        .map((m) => m.genericName.value ?? m.name.value)
        .filter((name): name is string => name !== null);

      if (drugNames.length > 0) {
        priceDispatch({ type: "START_PRICES" });
        callPrices(drugNames)
          .then((data) => priceDispatch({ type: "PRICES_SUCCESS", data }))
          .catch(() => priceDispatch({ type: "PRICES_ERROR" }));
      }
    } catch (err) {
      URL.revokeObjectURL(preview);
      dispatch({
        type: "EXTRACTION_ERROR",
        error: err instanceof Error ? err.message : "Error desconocido",
      });
    }
  };

  const handleExplain = (index: number) => {
    if (state.phase !== "extracted") return;
    if (state.explanations[index] || state.explaining[index]) return;
    dispatch({ type: "START_EXPLAIN", index });
    callInterpretSingle(state.extraction, index, state.context)
      .then((card) => dispatch({ type: "EXPLAIN_SUCCESS", index, card }))
      .catch(() => dispatch({ type: "EXPLAIN_ERROR", index }));
  };

  const handleReset = () => {
    if (state.phase !== "idle" && state.phase !== "extractionError" && "preview" in state) {
      URL.revokeObjectURL(state.preview);
    }
    dispatch({ type: "RESET" });
    priceDispatch({ type: "RESET" });
  };

  // --- Upload screen: full-viewport, no shell header ---
  if (state.phase === "idle") {
    return <UploadForm onSubmit={handleSubmit} disabled={false} />;
  }

  // --- All other states: shell with header ---
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <ResultsHeader onReset={handleReset} />

      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-8 space-y-6">

        {/* Extracting */}
        {state.phase === "extracting" && (
          <>
            <PrescriptionPreview src={state.preview} />
            <p className="text-center text-slate-400 text-sm font-medium tracking-wide animate-pulse">
              Leyendo la receta…
            </p>
            <SkeletonCard />
            <SkeletonCard />
          </>
        )}

        {/* Error */}
        {state.phase === "extractionError" && (
          <ErrorBanner message={state.error} onRetry={handleReset} />
        )}

        {/* Results */}
        {state.phase === "extracted" && (
          <>
            <PrescriptionPreview src={state.preview} />

            <section>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
                Medicamentos detectados
              </p>
              <div className="space-y-4">
                {state.extraction.medications.map((med, i) => (
                  <ExtractionCard
                    key={i}
                    medication={med}
                    onExplain={() => handleExplain(i)}
                    explanation={state.explanations[i] ?? null}
                    isExplaining={state.explaining[i] ?? false}
                  />
                ))}
              </div>

              {state.extraction.rawPrescriptionNotes && (
                <p className="text-slate-400 text-sm mt-4 italic pl-4 border-l-2 border-slate-200">
                  Notas: {state.extraction.rawPrescriptionNotes}
                </p>
              )}
            </section>

            {/* Prices */}
            {priceState.status === "loading" && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden animate-pulse">
                <div className="px-6 py-5 space-y-3">
                  <div className="h-4 w-1/3 bg-slate-200 rounded-lg" />
                  <div className="h-14 bg-slate-100 rounded-xl" />
                  <div className="h-14 bg-slate-100 rounded-xl" />
                </div>
              </div>
            )}
            {priceState.status === "loaded" && <PriceComparison data={priceState.data} />}
            {priceState.status === "error" && (
              <p className="text-sm text-slate-400 text-center py-2">
                No se pudieron obtener precios en este momento.
              </p>
            )}
          </>
        )}
      </main>
    </div>
  );
}
