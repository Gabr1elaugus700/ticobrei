export default function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-brand-ink/60">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-soft border-t-brand-primary" />
        <p className="text-sm">Consultando a Omie...</p>
      </div>
    </div>
  );
}
