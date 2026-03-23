"use client";

import { useReducer, useState } from "react";
import { UploadForm } from "./components/UploadForm";
import { PrescriptionPreview } from "./components/PrescriptionPreview";
import { ExtractionCard } from "./components/ExtractionCard";
import { PriceComparison } from "./components/PriceComparison";
import { LocationBanner } from "./components/LocationBanner";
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

type LocationState =
  | { status: "pending" }
  | { status: "resolved"; coords: { lat: number; lng: number } | null };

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
        explanations: {},
        explaining: {},
      };
    case "EXTRACTION_ERROR":
      return { phase: "extractionError", error: action.error };
    case "START_EXPLAIN":
      if (state.phase !== "extracted") return state;
      return {
        ...state,
        explaining: { ...state.explaining, [action.index]: true },
      };
    case "EXPLAIN_SUCCESS":
      if (state.phase !== "extracted") return state;
      return {
        ...state,
        explanations: { ...state.explanations, [action.index]: action.card },
        explaining: { ...state.explaining, [action.index]: false },
      };
    case "EXPLAIN_ERROR":
      if (state.phase !== "extracted") return state;
      return {
        ...state,
        explaining: { ...state.explaining, [action.index]: false },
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

async function callPrices(
  drugNames: string[],
  coords: { lat: number; lng: number } | null
) {
  const res = await fetch("/api/prices", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      drugNames,
      ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
    }),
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
  const [locationState, setLocationState] = useState<LocationState>({ status: "pending" });
  const [pendingDrugNames, setPendingDrugNames] = useState<string[]>([]);

  const handleSubmit = async (file: File, context: string | null) => {
    const preview = URL.createObjectURL(file);
    dispatch({ type: "START_EXTRACTION", preview, context });

    try {
      const extraction = await callExtract(file, context);
      dispatch({ type: "EXTRACTION_SUCCESS", extraction });

      // Fire prices in parallel
      const drugNames = extraction.medications
        .map((m) => m.name.value)
        .filter((name): name is string => name !== null);

      if (drugNames.length > 0) {
        setPendingDrugNames(drugNames);
        setLocationState({ status: "pending" });
      }
    } catch (err) {
      URL.revokeObjectURL(preview);
      dispatch({
        type: "EXTRACTION_ERROR",
        error: err instanceof Error ? err.message : "Error desconocido",
      });
    }
  };

  const handleLocationResolved = (coords: { lat: number; lng: number } | null) => {
    setLocationState({ status: "resolved", coords });
    if (pendingDrugNames.length > 0) {
      priceDispatch({ type: "START_PRICES" });
      callPrices(pendingDrugNames, coords)
        .then((data) => priceDispatch({ type: "PRICES_SUCCESS", data }))
        .catch(() => priceDispatch({ type: "PRICES_ERROR" }));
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
    if (
      state.phase !== "idle" &&
      state.phase !== "extractionError" &&
      "preview" in state
    ) {
      URL.revokeObjectURL(state.preview);
    }
    dispatch({ type: "RESET" });
    priceDispatch({ type: "RESET" });
    setLocationState({ status: "pending" });
    setPendingDrugNames([]);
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

      {/* Extracted — show results with per-medication explain */}
      {state.phase === "extracted" && (
        <div className="space-y-6">
          <PrescriptionPreview src={state.preview} />

          <div>
            <h2 className="text-gray-400 text-sm mb-3">
              Datos extraídos de la receta
            </h2>
            <div className="space-y-3">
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
              <p className="text-gray-400 text-sm mt-3 italic">
                Notas: {state.extraction.rawPrescriptionNotes}
              </p>
            )}
          </div>

          {/* Location Banner */}
          {locationState.status === "pending" && pendingDrugNames.length > 0 && (
            <LocationBanner onResolved={handleLocationResolved} />
          )}

          {/* Prices */}
          {priceState.status === "loading" && (
            <div className="text-sm text-gray-500 animate-pulse">
              Buscando precios...
            </div>
          )}
          {priceState.status === "loaded" && (
            <PriceComparison data={priceState.data} />
          )}
          {priceState.status === "error" && (
            <p className="text-sm text-gray-500">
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
