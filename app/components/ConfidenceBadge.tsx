import type { Confidence } from "@/types/prescription";

const BADGE_STYLES: Record<Confidence, string> = {
  high: "bg-green-900/50 text-green-400 border-green-700",
  medium: "bg-amber-900/50 text-amber-400 border-amber-700",
  low: "bg-red-900/50 text-red-400 border-red-700",
};

const BADGE_LABELS: Record<Confidence, string> = {
  high: "alta confianza",
  medium: "confianza media",
  low: "baja confianza",
};

export function ConfidenceBadge({ confidence }: { confidence: Confidence }) {
  return (
    <span
      className={`inline-block px-2 py-0.5 text-xs rounded border ${BADGE_STYLES[confidence]}`}
    >
      {BADGE_LABELS[confidence]}
    </span>
  );
}
