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
    medication.duration.confidence,
    medication.route.confidence,
    medication.genericName.confidence,
    medication.specialInstructions.confidence,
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
