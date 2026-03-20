export function PrescriptionPreview({ src }: { src: string }) {
  return (
    <div className="bg-gray-900 border border-gray-700 rounded-lg p-3">
      <p className="text-gray-400 text-xs mb-2">Receta original</p>
      <img
        src={src}
        alt="Receta médica subida"
        className="w-full rounded max-h-64 object-contain"
      />
    </div>
  );
}
