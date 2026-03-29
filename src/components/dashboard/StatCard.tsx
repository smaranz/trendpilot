'use client';

export function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-dark border border-yellow-dim p-4 card-glow transition-all">
      <p className="font-mono text-[10px] text-yellow-muted uppercase tracking-widest">{label}</p>
      <p className="font-mono text-3xl font-bold text-yellow mt-1">{value}</p>
      {sub && <p className="font-mono text-xs text-yellow-muted mt-1">{sub}</p>}
    </div>
  );
}
