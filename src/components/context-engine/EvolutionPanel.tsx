'use client';

type EvolutionEntry = { id: string; change_type: string; old_value: string; new_value: string; reason: string; created_at: string };

export function EvolutionPanel({ entries }: { entries: EvolutionEntry[] }) {
  const typeColors: Record<string, string> = {
    threshold: 'border-blue-400/50',
    source_weight: 'border-purple-400/50',
    rule_added: 'border-green-400/50',
    rule_modified: 'border-orange-400/50',
  };

  return (
    <div className="bg-dark border border-yellow-dim p-5 ml-4 card-glow">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-8 h-8 bg-yellow text-black flex items-center justify-center font-mono font-bold text-sm -ml-9">4</div>
        <h3 className="font-mono text-sm font-bold text-yellow uppercase tracking-widest">Evolution</h3>
        <span className="font-mono text-[10px] text-yellow-muted">SELF-IMPROVEMENT LOG</span>
      </div>

      {entries.length > 0 ? (
        <div className="space-y-2">
          {entries.map(e => (
            <div key={e.id} className={`bg-dark-deep border p-3 ${typeColors[e.change_type] || 'border-yellow-dim'}`}>
              <div className="flex items-center gap-2 mb-1">
                <span className="font-mono text-[10px] bg-yellow/10 text-yellow px-1.5 py-0.5 uppercase">{e.change_type}</span>
              </div>
              <div className="flex items-center gap-2 font-mono text-xs">
                <span className="text-red-400 line-through">{e.old_value}</span>
                <span className="text-yellow-muted">→</span>
                <span className="text-green-400">{e.new_value}</span>
              </div>
              <p className="font-mono text-[10px] text-yellow-muted mt-1">{e.reason}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="font-mono text-xs text-yellow-muted">No evolution changes for this cycle.</p>
      )}
    </div>
  );
}
