"use client";

import { useState } from "react";
import type { DrugPriceComparison, PharmacyBranch } from "@/types/prescription";

function formatPrice(price: number | null): string {
  if (price === null) return "—";
  return price.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
  });
}

function TrophyIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M6 9H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h2M18 9h2a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M6 3h12v9a6 6 0 0 1-12 0V3Z" stroke="currentColor" strokeWidth="2" />
      <path d="M12 21v-3M8 21h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
    >
      <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function BranchRow({ branch, isBest }: { branch: PharmacyBranch; isBest: boolean }) {
  return (
    <div
      className={`flex items-center justify-between rounded-xl px-3 py-2.5 transition-colors ${
        isBest
          ? "bg-emerald-50 border border-emerald-200"
          : "border border-transparent hover:bg-slate-50"
      }`}
    >
      <div className="min-w-0">
        {isBest && (
          <div className="mb-1 flex items-center gap-1 text-xs font-bold text-emerald-700">
            <TrophyIcon />
            Mejor precio
          </div>
        )}
        <div className={`font-medium text-sm ${isBest ? "text-slate-900" : "text-slate-600"}`}>
          {branch.branchName}
        </div>
        {branch.address && (
          <div className="truncate text-xs text-slate-400 mt-0.5">
            {branch.address}
            {branch.distanceKm !== null && ` · ${branch.distanceKm} km`}
          </div>
        )}
        <div className="flex items-center gap-2 mt-1">
          {(branch.source === "farmacity" || branch.source === "scraper") && (
            <span className="inline-block bg-blue-50 border border-blue-100 rounded-md px-1.5 py-0.5 text-xs text-blue-600 font-medium">
              Precio online
            </span>
          )}
          {branch.url && (
            <a
              href={branch.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-blue-500 hover:text-blue-700 hover:underline"
            >
              {branch.source === "alfabeta"
                ? "Ver en Alfabeta"
                : branch.source === "farmacity" || branch.source === "scraper"
                  ? "Ver en Farmacity"
                  : "Ver precio"}
            </a>
          )}
        </div>
      </div>
      <div
        className={`ml-4 shrink-0 text-lg font-bold tabular-nums ${
          isBest ? "text-emerald-700" : "text-slate-500"
        }`}
      >
        {formatPrice(branch.price)}
      </div>
    </div>
  );
}

export function PriceComparisonCard({ comparison }: { comparison: DrugPriceComparison }) {
  const [expanded, setExpanded] = useState(false);

  if (!comparison.found) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-slate-900">{comparison.drugName}</h4>
          <span className="text-sm text-slate-400">No encontrado</span>
        </div>
        <p className="mt-2 text-sm text-slate-400">
          No se encontraron precios en este momento.
        </p>
      </div>
    );
  }

  const hiddenCount = comparison.allBranches.length - comparison.bestPerChain.length;

  return (
    <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4">
      <h4 className="font-semibold text-slate-900 mb-3">{comparison.drugName}</h4>

      <div className="space-y-1.5">
        {comparison.bestPerChain.map((branch, i) => (
          <BranchRow key={`${branch.chain}-${branch.branchName}`} branch={branch} isBest={i === 0} />
        ))}
      </div>

      {expanded && (
        <div className="mt-3 space-y-1 border-t border-slate-100 pt-3">
          <p className="mb-2 text-xs text-slate-400 font-medium">Otras presentaciones</p>
          {comparison.allBranches
            .filter(
              (b) =>
                !comparison.bestPerChain.some(
                  (best) => best.branchName === b.branchName && best.chain === b.chain
                )
            )
            .map((branch, i) => (
              <BranchRow
                key={`${branch.chain}-${branch.branchName}-${i}`}
                branch={branch}
                isBest={false}
              />
            ))}
        </div>
      )}

      {hiddenCount > 0 && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 w-full flex items-center justify-center gap-1.5 text-xs text-slate-500 hover:text-slate-700 py-1.5 cursor-pointer transition-colors"
        >
          <ChevronIcon expanded={expanded} />
          {expanded
            ? "Ocultar presentaciones"
            : `Ver ${hiddenCount} presentacion${hiddenCount !== 1 ? "es" : ""} más`}
        </button>
      )}
    </div>
  );
}
