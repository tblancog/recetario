"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ACCEPTED_FILE_TYPES,
  MAX_FILE_SIZE,
  MAX_USER_CONTEXT_LENGTH,
} from "@/types/prescription";

interface UploadFormProps {
  onSubmit: (file: File, context: string | null) => void;
  disabled: boolean;
}

function UploadCloudIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M12 15V7M12 7L9.5 9.5M12 7L14.5 9.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.5 18.5A4.5 4.5 0 0 1 7.5 9.5a.5.5 0 0 1 .1 0A5 5 0 0 1 17 10a4 4 0 0 1-.5 8"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PdfIcon() {
  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="10" fill="#EFF6FF" />
      <rect
        x="10"
        y="6"
        width="16"
        height="20"
        rx="2"
        fill="white"
        stroke="#BFDBFE"
        strokeWidth="1.5"
      />
      <path
        d="M20 6v6h6"
        stroke="#BFDBFE"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="8" y="22" width="24" height="12" rx="3" fill="#2563EB" />
      <text
        x="20"
        y="31"
        fontSize="6"
        fill="white"
        textAnchor="middle"
        fontWeight="800"
        fontFamily="system-ui, sans-serif"
      >
        PDF
      </text>
    </svg>
  );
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
    if (
      !ACCEPTED_FILE_TYPES.includes(
        f.type as (typeof ACCEPTED_FILE_TYPES)[number],
      )
    ) {
      return "Solo se aceptan archivos PDF.";
    }
    if (f.size > MAX_FILE_SIZE) {
      return "El PDF no puede superar los 5 MB.";
    }
    return null;
  }, []);

  const handleFile = useCallback(
    (f: File) => {
      const err = validateFile(f);
      if (err) {
        setError(err);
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
    [validateFile],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const dropped = e.dataTransfer.files[0];
      if (dropped) handleFile(dropped);
    },
    [handleFile],
  );

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!file) return;
    onSubmit(file, context.trim() || null);
  };

  const isPdf = file?.type === "application/pdf";

  return (
    /* Full-viewport gradient — no scrolling */
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-blue-700 to-indigo-700 flex flex-col relative overflow-hidden">
      {/* Subtle grid texture */}
      <div
        className="absolute inset-0 opacity-[0.06] pointer-events-none"
        aria-hidden="true"
        style={{
          backgroundImage:
            "linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />

      {/* Logo — top left */}
      <div className="relative z-10 px-8 pt-7 flex items-center gap-2.5 shrink-0">
        <div className="w-8 h-8 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M12 5v14M5 12h14"
              stroke="white"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <span className="text-white font-bold text-lg tracking-tight">
          Recetario
        </span>
      </div>

      {/* Centered content — 2-col on desktop, stacked on mobile */}
      <div className="relative z-10 flex-1 flex items-center">
        <div className="w-full max-w-5xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          {/* ── Left: Hero copy ── */}
          <div className="text-white">
            <h1 className="text-4xl sm:text-5xl font-extrabold leading-[1.1] tracking-tight mb-5">
              Entendé tu
              <br />
              receta médica
              <br />
              en minutos
            </h1>
            <p className="text-blue-200 text-base sm:text-lg leading-relaxed max-w-sm">
              Subí el PDF de tu receta electrónica y te explicamos cada
              medicamento en español simple, con precios actuales en farmacias
              argentinas.
            </p>

            {/* Trust pills — only visible on desktop */}
            <div className="hidden lg:flex flex-col gap-3 mt-10">
              {(
                [
                  {
                    svg: (
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <rect
                          x="5"
                          y="11"
                          width="14"
                          height="10"
                          rx="2"
                          stroke="currentColor"
                          strokeWidth="1.75"
                        />
                        <path
                          d="M8 11V7a4 4 0 0 1 8 0v4"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                        />
                      </svg>
                    ),
                    label: "Tu receta no se guarda en ningún servidor",
                  },
                  {
                    svg: (
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M13 2L4.09 12.96A1 1 0 0 0 5 14.5h5.5L11 22l8.91-10.96A1 1 0 0 0 19 9.5H13.5L13 2Z"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ),
                    label: "Resultados en segundos con IA",
                  },
                  {
                    svg: (
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9Z"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M9 22V12h6v10"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ),
                    label: "Precios reales en farmacias argentinas",
                  },
                ] as { svg: React.ReactNode; label: string }[]
              ).map(({ svg, label }) => (
                <div
                  key={label}
                  className="flex items-center gap-3 text-blue-100 text-sm"
                >
                  <span className="text-blue-300 shrink-0">{svg}</span>
                  {label}
                </div>
              ))}
            </div>
          </div>

          {/* ── Right: Form card ── */}
          <div className="bg-white rounded-3xl shadow-2xl p-6 sm:p-8">
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Drop zone */}
              <div
                role="button"
                tabIndex={0}
                aria-label="Subir archivo PDF de receta médica"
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
                className={`
                  border-2 border-dashed rounded-2xl py-8 px-4 text-center cursor-pointer
                  transition-all duration-150 select-none
                  focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/30
                  ${
                    isDragging
                      ? "border-blue-400 bg-blue-50 scale-[1.01]"
                      : file
                        ? "border-blue-200 bg-blue-50/60"
                        : "border-slate-200 hover:border-blue-300 hover:bg-slate-50"
                  }
                `}
              >
                  {preview && !isPdf ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={preview}
                      alt="Vista previa de la receta"
                      className="max-h-36 mx-auto rounded-xl shadow-sm"
                    />
                  ) : file && isPdf ? (
                    <div className="flex flex-col items-center gap-2">
                      <PdfIcon />
                      <div>
                        <p className="text-slate-800 text-sm font-semibold">
                          {file.name.length > 30
                            ? file.name.slice(0, 30) + "..."
                            : file.name}
                        </p>
                        <p className="text-slate-400 text-xs mt-0.5">
                          {(file.size / 1024 / 1024).toFixed(1)} MB · PDF listo
                        </p>
                      </div>
                      <span className="text-xs text-blue-600">
                        Cambiar archivo
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-blue-50 flex items-center justify-center text-blue-400">
                        <UploadCloudIcon />
                      </div>
                      <div>
                        <p className="text-slate-700 font-medium text-sm">
                          Arrastrá tu receta acá o{" "}
                          <span className="text-blue-600">
                            seleccioná el archivo
                          </span>
                        </p>
                        <p className="text-slate-400 text-xs mt-1">
                          Solo PDF · Máximo 5 MB
                        </p>
                      </div>
                    </div>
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
                <div className="flex items-center gap-2 text-red-700 text-sm bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 16 16"
                    fill="currentColor"
                    aria-hidden="true"
                    className="shrink-0 text-red-500"
                  >
                    <path d="M8 1.333A6.667 6.667 0 1 0 8 14.667A6.667 6.667 0 0 0 8 1.333Zm0 10a.667.667 0 1 1 0-1.334.667.667 0 0 1 0 1.334Zm.667-3.333a.667.667 0 0 1-1.334 0V5.333a.667.667 0 0 1 1.334 0V8Z" />
                  </svg>
                  {error}
                </div>
              )}

              {/* Context field */}
              <div className="space-y-1.5">
                <label
                  className="block text-sm font-medium text-slate-700"
                  htmlFor="context-field"
                >
                  Contexto adicional{" "}
                  <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <textarea
                  id="context-field"
                  value={context}
                  onChange={(e) => setContext(e.target.value)}
                  maxLength={MAX_USER_CONTEXT_LENGTH}
                  placeholder='Ej: "receta de mi cardiólogo", "es para mi mamá de 70 años"'
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 resize-none transition-colors"
                />
                <p className="text-slate-400 text-xs text-right">
                  {context.length}/{MAX_USER_CONTEXT_LENGTH}
                </p>
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={!file || disabled}
                className="w-full py-3.5 rounded-2xl font-bold text-base transition-all duration-150 cursor-pointer
                  bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white
                  shadow-lg shadow-blue-600/20 hover:shadow-xl hover:shadow-blue-600/30
                  disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed"
              >
                {disabled ? "Analizando…" : "Analizar receta"}
              </button>
            </form>

            {/* Trust row — mobile only, inside the card */}
            <div className="lg:hidden mt-5 pt-5 border-t border-slate-100 flex justify-around text-center">
              {["Sin almacenamiento", "IA en segundos", "Precios reales"].map(
                (label) => (
                  <span key={label} className="text-xs text-slate-400">
                    {label}
                  </span>
                ),
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
