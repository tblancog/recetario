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
            error: err instanceof Error ? err.message : "Error desconocido",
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
      URL.revokeObjectURL(preview);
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
      "preview" in state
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
