import type { MedicationCard as MedicationCardType } from "@/types/prescription";

function InfoSection({ label, content }: { label: string; content: string }) {
  return (
    <div>
      <p className="text-[10px] font-bold text-blue-500 uppercase tracking-[0.1em] mb-1.5">
        {label}
      </p>
      <p className="text-slate-700 text-sm leading-relaxed">{content}</p>
    </div>
  );
}

export function MedicationCard({ card }: { card: MedicationCardType }) {
  return (
    <div className="bg-gradient-to-b from-blue-50/80 to-indigo-50/40">
      {/* Card header */}
      <div className="px-6 pt-5 pb-4 border-b border-blue-100/60">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M9 3H5a2 2 0 0 0-2 2v4M9 3h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18"
                stroke="#2563EB"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <h4 className="font-bold text-slate-900 text-sm">{card.name}</h4>
        </div>
      </div>

      <div className="px-6 py-5 space-y-5">
        {card.confidenceWarning && (
          <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0 mt-0.5 text-amber-500">
              <path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <p className="text-amber-800 text-xs leading-relaxed">{card.confidenceWarning}</p>
          </div>
        )}

        <InfoSection label="¿Para qué sirve?" content={card.purpose} />
        <InfoSection label="¿Cómo tomarlo?" content={card.howToTake} />
        <InfoSection label="Efectos secundarios" content={card.sideEffects} />

        <p className="text-xs text-slate-400 leading-relaxed pt-1 border-t border-blue-100/80">
          {card.disclaimer}
        </p>
      </div>
    </div>
  );
}
