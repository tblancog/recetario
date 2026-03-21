"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ACCEPTED_FILE_TYPES, MAX_FILE_SIZE, MAX_USER_CONTEXT_LENGTH } from "@/types/prescription";

interface UploadFormProps {
  onSubmit: (file: File, context: string | null) => void;
  disabled: boolean;
}

export function UploadForm({ onSubmit, disabled }: UploadFormProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [context, setContext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const validateFile = useCallback((f: File): string | null => {
    if (!ACCEPTED_FILE_TYPES.includes(f.type as typeof ACCEPTED_FILE_TYPES[number])) {
      return "Solo se aceptan archivos PDF.";
    }
    if (f.size > MAX_FILE_SIZE) {
      return "El PDF no puede superar los 5 MB.";
    }
    return null;
  }, []);

  const handleFile = useCallback(
    (f: File) => {
      const validationError = validateFile(f);
      if (validationError) {
        setError(validationError);
        setFile(null);
        setPreview(null);
        return;
      }
      setError(null);
      setFile(f);
      setPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(f);
      });
    },
    [validateFile]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const dropped = e.dataTransfer.files[0];
      if (dropped) handleFile(dropped);
    },
    [handleFile]
  );

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!file) return;
    onSubmit(file, context.trim() || null);
  };

  const isPdf = file?.type === "application/pdf";

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-lg mx-auto space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold mb-1">Recetario</h1>
        <p className="text-gray-400 text-sm">
          Subí el PDF de tu receta electrónica y te explicamos qué dice
        </p>
      </div>

      {/* Drop zone */}
      <div
        role="button"
        tabIndex={0}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
          isDragging
            ? "border-blue-500 bg-blue-500/10"
            : "border-gray-600 hover:border-gray-400 bg-gray-900/50"
        }`}
      >
        {preview && !isPdf ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt="Vista previa de la receta"
            className="max-h-48 mx-auto rounded"
          />
        ) : file && isPdf ? (
          <div className="flex flex-col items-center gap-2">
            <div className="text-4xl">📄</div>
            <p className="text-gray-300 text-sm font-medium">{file.name}</p>
            <p className="text-gray-500 text-xs">PDF seleccionado</p>
          </div>
        ) : (
          <>
            <div className="text-3xl mb-2">+</div>
            <p className="text-gray-300">
              Arrastrá tu receta acá o tocá para seleccionar
            </p>
            <p className="text-gray-500 text-xs mt-1">
              Solo PDF · Máximo 5 MB
            </p>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_FILE_TYPES.join(",")}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
          className="hidden"
        />
      </div>

      {error && (
        <p className="text-red-400 text-sm">{error}</p>
      )}

      {/* Context field */}
      <div>
        <label className="block text-gray-400 text-sm mb-1">
          Contexto adicional (opcional)
        </label>
        <textarea
          value={context}
          onChange={(e) => setContext(e.target.value)}
          maxLength={MAX_USER_CONTEXT_LENGTH}
          placeholder='Ej: "receta de mi cardiólogo", "es para mi mamá de 70 años"'
          rows={2}
          className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-gray-500 resize-none"
        />
        <p className="text-gray-600 text-xs text-right mt-0.5">
          {context.length}/{MAX_USER_CONTEXT_LENGTH}
        </p>
      </div>

      {/* Submit */}
      <button
        type="submit"
        disabled={!file || disabled}
        className="w-full py-3 rounded-lg font-medium transition-colors bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:text-gray-500 disabled:cursor-not-allowed"
      >
        {disabled ? "Analizando..." : "Analizar receta"}
      </button>
    </form>
  );
}
