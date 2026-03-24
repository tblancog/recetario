import type { ExtractedMedication, MedicationCard as MedicationCardType } from "@/types/prescription";
import { ConfidenceBadge } from "./ConfidenceBadge";
import { MedicationCard } from "./MedicationCard";

function FieldChip({
  label,
  field,
}: {
  label: string;
  field: { value: string | null; confidence: "high" | "medium" | "low" };
}) {
  if (field.value === null && field.confidence === "low") {
    return (
      <span className="inline-flex items-center gap-1.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-lg px-3 py-1.5 text-xs font-medium">
        <span className="text-amber-400 font-normal">{label}</span>
        <em className="not-italic">ilegible</em>
      </span>
    );
  }
  if (field.value === null) return null;
  return (
    <span className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-700 rounded-lg px-3 py-1.5 text-xs font-medium">
      <span className="text-slate-400 font-normal">{label}</span>
      {field.value}
      {field.confidence !== "high" && (
        <ConfidenceBadge confidence={field.confidence} />
      )}
    </span>
  );
}

const ACCENT_GRADIENT: Record<"low" | "medium" | "high", string> = {
  low: "from-red-500 to-rose-400",
  medium: "from-amber-400 to-yellow-400",
  high: "from-emerald-500 to-teal-400",
};

export function ExtractionCard({
  medication,
  onExplain,
  explanation,
  isExplaining,
}: {
  medication: ExtractedMedication;
  onExplain: () => void;
  explanation: MedicationCardType | null;
  isExplaining: boolean;
}) {
  const allConfidences = [
    medication.name.confidence,
    medication.dose.confidence,
    medication.frequency.confidence,
    medication.duration.confidence,
    medication.route.confidence,
    medication.genericName.confidence,
    medication.specialInstructions.confidence,
  ];
  const worstConfidence: "low" | "medium" | "high" = allConfidences.includes("low")
    ? "low"
    : allConfidences.includes("medium")
      ? "medium"
      : "high";

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Confidence accent bar */}
      <div className={`h-1 w-full bg-gradient-to-r ${ACCENT_GRADIENT[worstConfidence]}`} />

      <div className="p-6">
        {/* Drug name — large and prominent */}
        <div className="mb-4">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-2xl font-bold text-slate-900 leading-tight tracking-tight">
              {medication.name.value ?? "Nombre ilegible"}
            </h3>
            {worstConfidence !== "high" && (
              <span className="shrink-0 mt-1">
                <ConfidenceBadge confidence={worstConfidence} />
              </span>
            )}
          </div>
          {medication.genericName.value && (
            <p className="text-slate-500 text-sm mt-1 font-medium">
              {medication.genericName.value}
            </p>
          )}
        </div>

        {/* Fields as chips */}
        <div className="flex flex-wrap gap-2 mb-5">
          <FieldChip label="Dosis" field={medication.dose} />
          <FieldChip label="Frecuencia" field={medication.frequency} />
          <FieldChip label="Duración" field={medication.duration} />
          <FieldChip label="Vía" field={medication.route} />
        </div>

        {medication.specialInstructions.value && (
          <p className="text-slate-500 text-sm mb-4 italic leading-relaxed">
            {medication.specialInstructions.value}
          </p>
        )}

        {medication.isControlledSubstance && (
          <div className="mb-4 flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5 text-red-700 text-xs font-semibold">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
              <path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Sustancia controlada — requiere receta especial
          </div>
        )}

        {/* Explicame CTA — full width, prominent */}
        {!explanation && !isExplaining && (
          <button
            onClick={onExplain}
            className="w-full py-3 rounded-xl font-semibold text-sm transition-all duration-150 cursor-pointer
              bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white
              shadow-md shadow-blue-600/20 hover:shadow-lg hover:shadow-blue-600/25"
          >
            Explicame este medicamento
          </button>
        )}

        {isExplaining && (
          <div className="flex items-center justify-center gap-2.5 py-3 text-sm text-slate-400">
            <svg className="animate-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeOpacity="0.2" />
              <path d="M12 2a10 10 0 0 1 10 10" stroke="#2563EB" strokeWidth="3" strokeLinecap="round" />
            </svg>
            Generando explicación…
          </div>
        )}
      </div>

      {/* Explanation — visually distinct section below */}
      {explanation && (
        <div className="border-t border-slate-100">
          <MedicationCard card={explanation} />
        </div>
      )}
    </div>
  );
}
