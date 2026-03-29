'use client';

type Cycle = { id: number; hit_rate: number | null; signals_passed: number; context_tokens_used: number | null; status: string };

export function MemoryPanel({ cycles }: { cycles: Cycle[] }) {
  const completed = cycles.filter(c => c.status === 'completed').slice(0, 5);

  return (
    <div className="bg-dark border border-yellow-dim p-5 ml-4 card-glow">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-8 h-8 bg-yellow text-black flex items-center justify-center font-mono font-bold text-sm -ml-9">3</div>
        <h3 className="font-mono text-sm font-bold text-yellow uppercase tracking-widest">Memory</h3>
        <span className="font-mono text-[10px] text-yellow-muted">PAST CYCLE LEARNINGS</span>
      </div>

      {completed.length > 0 ? (
        <div className="space-y-2">
          {completed.map(c => (
            <div key={c.id} className="flex items-center gap-4 bg-dark-deep border border-yellow-dim p-3">
              <span className="font-mono text-xs text-yellow-muted">Cycle #{c.id}</span>
              <div className="flex-1 h-1.5 bg-dark relative overflow-hidden border border-yellow-dim">
                <div
                  className="h-full bg-yellow transition-all"
                  style={{ width: `${(c.hit_rate || 0) * 100}%` }}
                />
              </div>
              <span className="font-mono text-xs text-yellow font-bold">
                {c.hit_rate !== null ? `${Math.round(c.hit_rate * 100)}%` : '—'}
              </span>
              <span className="font-mono text-[10px] text-yellow-muted">
                {c.signals_passed} signals · {(c.context_tokens_used || 0).toLocaleString()} tokens
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="font-mono text-xs text-yellow-muted">No completed cycles yet.</p>
      )}
    </div>
  );
}
