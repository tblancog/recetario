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
