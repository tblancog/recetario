export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="bg-red-900/30 border border-red-700 rounded-lg p-4 text-red-300">
      <p>{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-2 text-sm underline hover:text-red-200"
        >
          Intentar de nuevo
        </button>
      )}
    </div>
  );
}
