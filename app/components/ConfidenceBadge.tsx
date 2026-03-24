import type { Confidence } from "@/types/prescription";

const BADGE_STYLES: Record<Confidence, string> = {
  high: "bg-emerald-50 text-emerald-700 border-emerald-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-red-50 text-red-700 border-red-200",
};

const DOT_STYLES: Record<Confidence, string> = {
  high: "bg-emerald-500",
  medium: "bg-amber-500",
  low: "bg-red-500",
};

const BADGE_LABELS: Record<Confidence, string> = {
  high: "alta",
  medium: "media",
  low: "baja confianza",
};

export function ConfidenceBadge({ confidence }: { confidence: Confidence }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full border font-medium ${BADGE_STYLES[confidence]}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_STYLES[confidence]}`} aria-hidden="true" />
      {BADGE_LABELS[confidence]}
    </span>
  );
}
