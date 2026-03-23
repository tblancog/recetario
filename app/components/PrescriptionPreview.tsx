export function PrescriptionPreview({ src }: { src: string }) {
  return (
    <div className="bg-gray-900 border border-gray-700 rounded-lg p-3">
      <p className="text-gray-400 text-xs mb-2">Receta original</p>
      <iframe
        src={`${src}#toolbar=0&navpanes=0&scrollbar=0`}
        title="Receta médica PDF"
        className="w-full rounded h-80"
      />
    </div>
  );
}
