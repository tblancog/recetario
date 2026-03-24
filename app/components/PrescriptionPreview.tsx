export function PrescriptionPreview({ src }: { src: string }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-100 bg-slate-50/80">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="text-slate-400 shrink-0">
          <rect x="4" y="2" width="16" height="20" rx="2" stroke="currentColor" strokeWidth="1.75" />
          <path d="M8 7h8M8 11h8M8 15h5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
        <p className="text-slate-400 text-xs font-medium tracking-wide">Receta original</p>
      </div>
      <iframe
        src={`${src}#toolbar=0&navpanes=0&scrollbar=0`}
        title="Receta médica PDF"
        className="w-full h-80 block"
      />
    </div>
  );
}
