"use client";

import { useRef, useState } from "react";

interface LocationBannerProps {
  onResolved: (coords: { lat: number; lng: number } | null) => void;
}

export function LocationBanner({ onResolved }: LocationBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  // cancelled ref ensures the geolocation callback is a no-op after user declines
  const cancelled = useRef(false);

  if (dismissed) return null;

  const handlePermit = () => {
    setDismissed(true);
    if (!navigator.geolocation) {
      onResolved(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (cancelled.current) return;
        onResolved({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        if (cancelled.current) return;
        onResolved(null); // browser denied or error → caller uses BA fallback
      }
    );
  };

  const handleDecline = () => {
    cancelled.current = true; // no-op any in-flight geolocation callback
    setDismissed(true);
    onResolved(null);
  };

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-blue-800 bg-blue-950/40 px-4 py-3 text-sm">
      <span className="text-blue-300">
        📍 ¿Podemos usar tu ubicación para mostrarte las farmacias más cercanas?
      </span>
      <div className="flex shrink-0 gap-3">
        <button
          onClick={handlePermit}
          className="rounded bg-blue-600 px-3 py-1 text-white hover:bg-blue-500"
        >
          Permitir
        </button>
        <button
          onClick={handleDecline}
          className="text-gray-500 hover:text-gray-300"
        >
          No gracias
        </button>
      </div>
    </div>
  );
}
