/** 불러오는 중 표시. */
export function Spinner({ label = "불러오는 중이에요" }: { label?: string }) {
  return (
    <div role="status" className="flex flex-1 flex-col items-center justify-center gap-3 py-24">
      <span className="border-surface-2 border-t-primary size-8 animate-spin rounded-full border-[3px] motion-reduce:animate-none" />
      <span className="text-muted text-sm">{label}</span>
    </div>
  );
}
