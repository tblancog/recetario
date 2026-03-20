import type { PriceResult } from "@/types/prescription";

function formatPrice(price: number): string {
  return price.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
  });
}

export function PriceComparison({ data }: { data: PriceResult }) {
  return (
    <div className="space-y-4">
      <h3 className="text-gray-400 text-sm">Comparación de precios</h3>

      {data.comparisons.map((comparison) => {
        const validPrices = comparison.prices.filter((p) => p.price !== null);
        const minPrice = validPrices.length
          ? Math.min(...validPrices.map((p) => p.price!))
          : null;

        return (
          <div
            key={comparison.drugName}
            className="bg-gray-900 rounded-lg p-4"
          >
            <h4 className="font-semibold mb-3">{comparison.drugName}</h4>
            <div className="grid grid-cols-3 gap-3">
              {comparison.prices.map((pharmacyPrice) => (
                <div
                  key={pharmacyPrice.pharmacy}
                  className="bg-gray-800 rounded-lg p-3 text-center"
                >
                  <div className="text-gray-400 text-xs">
                    {pharmacyPrice.pharmacy}
                  </div>
                  <div
                    className={`text-xl font-bold mt-1 ${
                      pharmacyPrice.price !== null && pharmacyPrice.price === minPrice
                        ? "text-green-400"
                        : "text-gray-200"
                    }`}
                  >
                    {pharmacyPrice.price !== null
                      ? formatPrice(pharmacyPrice.price)
                      : "—"}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}

      <div className="bg-amber-900/30 border border-amber-700 rounded-lg p-3 text-amber-400 text-xs">
        Datos de demostración — los precios reales pueden variar. Consultado:{" "}
        {data.comparisons[0]?.queriedAt
          ? new Date(data.comparisons[0].queriedAt).toLocaleString("es-AR")
          : "—"}
      </div>
    </div>
  );
}
