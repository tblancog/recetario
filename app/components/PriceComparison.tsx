import type { PriceResult } from "@/types/prescription";
import { PriceComparisonCard } from "./PriceComparisonCard";

export function PriceComparison({ data }: { data: PriceResult }) {
  const timestamp = data.comparisons[0]?.queriedAt
    ? new Date(data.comparisons[0].queriedAt).toLocaleString("es-AR")
    : "—";

  return (
    <div className="space-y-4">
      <h3 className="text-sm text-gray-400">Comparación de precios</h3>
      {data.comparisons.map((comparison) => (
        <PriceComparisonCard key={comparison.drugName} comparison={comparison} />
      ))}
      <div className="rounded-lg border border-amber-700 bg-amber-900/30 p-3 text-xs text-amber-400">
        Los precios pueden variar. Consultá con la farmacia antes de ir. Consultado:{" "}
        {timestamp}
      </div>
    </div>
  );
}
