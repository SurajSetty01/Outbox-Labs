export function MailRowSkeleton() {
  return (
    <div className="flex h-[65px] items-center gap-6 border-b border-divider px-[26px]">
      <div className="skeleton h-3.5 w-[118px]" />
      <div className="skeleton h-chip w-[139px] rounded-pill" />
      <div className="skeleton h-3.5 flex-1" style={{ maxWidth: 420 }} />
      <div className="skeleton ml-auto h-4 w-4 rounded" />
    </div>
  );
}

export function MailListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading emails">
      {Array.from({ length: rows }, (_, i) => (
        <MailRowSkeleton key={i} />
      ))}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} />;
}
