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

function BranchRow({
  branch,
  isBest,
}: {
  branch: PharmacyBranch;
  isBest: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between rounded-lg px-3 py-2 ${
        isBest
          ? "border border-green-800 bg-green-950/40"
          : "border border-transparent"
      }`}
    >
      <div className="min-w-0">
        {isBest && (
          <div className="mb-0.5 text-xs font-semibold text-green-400">
            🏆 MEJOR PRECIO
          </div>
        )}
        <div className={`font-medium ${isBest ? "text-gray-100" : "text-gray-400"}`}>
          {branch.branchName}
        </div>
        {branch.address && (
          <div className="truncate text-xs text-gray-500">
            {branch.address}
            {branch.distanceKm !== null && ` · ${branch.distanceKm} km`}
          </div>
        )}
        {branch.source === "scraper" && (
          <span className="mt-0.5 inline-block rounded bg-amber-900/50 px-1.5 py-0.5 text-xs text-amber-400">
            Precio web — sin dirección
          </span>
        )}
      </div>
      <div
        className={`ml-4 shrink-0 text-lg font-bold ${
          isBest ? "text-green-400" : "text-gray-400"
        }`}
      >
        {formatPrice(branch.price)}
      </div>
    </div>
  );
}

export function PriceComparisonCard({ comparison }: { comparison: DrugPriceComparison }) {
  const [expanded, setExpanded] = useState(false);

  const locationLabel =
    comparison.locationUsed === "gps" ? "usando tu ubicación" : "Buenos Aires";

  if (!comparison.found) {
    return (
      <div className="rounded-lg bg-gray-900 p-4">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold">{comparison.drugName}</h4>
          <span className="text-sm text-gray-500">No encontrado</span>
        </div>
        <p className="mt-2 text-sm text-gray-600">
          No se encontraron precios en este momento.
        </p>
      </div>
    );
  }

  const hiddenCount = comparison.allBranches.length - comparison.bestPerChain.length;

  return (
    <div className="rounded-lg bg-gray-900 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="font-semibold">{comparison.drugName}</h4>
        <span className="text-xs text-gray-500">📍 {locationLabel}</span>
      </div>

      <div className="space-y-1.5">
        {comparison.bestPerChain.map((branch, i) => (
          <BranchRow key={`${branch.chain}-${branch.branchName}`} branch={branch} isBest={i === 0} />
        ))}
      </div>

      {expanded && (
        <div className="mt-3 space-y-1 border-t border-gray-800 pt-3">
          <p className="mb-2 text-xs text-gray-500">Todas las sucursales cercanas</p>
          {comparison.allBranches
            .filter(
              (b) =>
                !comparison.bestPerChain.some(
                  (best) => best.branchName === b.branchName && best.chain === b.chain
                )
            )
            .map((branch) => (
              <BranchRow
                key={`${branch.chain}-${branch.branchName}-${branch.distanceKm}`}
                branch={branch}
                isBest={false}
              />
            ))}
        </div>
      )}

      {hiddenCount > 0 && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 w-full text-center text-xs text-blue-400 hover:text-blue-300"
        >
          {expanded
            ? "▲ Ocultar sucursales"
            : `▼ Ver ${hiddenCount} sucursal${hiddenCount !== 1 ? "es" : ""} más`}
        </button>
      )}
    </div>
  );
}
