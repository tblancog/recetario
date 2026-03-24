import type { PriceResult } from "@/types/prescription";
import { PriceComparisonCard } from "./PriceComparisonCard";

export function PriceComparison({ data }: { data: PriceResult }) {
  const timestamp = data.comparisons[0]?.queriedAt
    ? new Date(data.comparisons[0].queriedAt).toLocaleString("es-AR")
    : "—";

  return (
    <div className="space-y-3">
      <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
        Comparación de precios
      </p>
      {data.comparisons.map((comparison) => (
        <PriceComparisonCard key={comparison.drugName} comparison={comparison} />
      ))}
      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0 mt-0.5 text-amber-500">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
          <path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span>
          Los precios pueden variar. Consultá con la farmacia antes de ir.{" "}
          <span className="text-amber-500">Consultado: {timestamp}</span>
        </span>
      </div>
    </div>
  );
}
