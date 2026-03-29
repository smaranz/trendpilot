'use client';

export function SelectionPanel({ found, filtered, tokensUsed }: { found: number; filtered: number; tokensUsed: number }) {
  const tokensSaved = Math.max(0, (found - filtered) * 500); // Estimate ~500 tokens per dropped signal

  return (
    <div className="bg-dark border border-yellow-dim p-5 ml-4 card-glow">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-8 h-8 bg-yellow text-black flex items-center justify-center font-mono font-bold text-sm -ml-9">1</div>
        <h3 className="font-mono text-sm font-bold text-yellow uppercase tracking-widest">Context Selection</h3>
        <span className="font-mono text-[10px] text-yellow-muted">PRE-LLM FILTERING</span>
      </div>

      {/* Funnel visualization */}
      <div className="flex items-center gap-4 mb-4">
        <div className="text-center">
          <div className="font-mono text-2xl font-bold text-yellow">{found}</div>
          <div className="font-mono text-[10px] text-yellow-muted">FOUND</div>
        </div>
        <div className="font-mono text-yellow-muted text-xl">→</div>
        <div className="flex-1 h-2 bg-dark-deep border border-yellow-dim relative overflow-hidden">
          <div
            className="h-full bg-yellow transition-all"
            style={{ width: found > 0 ? `${(filtered / found) * 100}%` : '0%' }}
          />
        </div>
        <div className="font-mono text-yellow-muted text-xl">→</div>
        <div className="text-center">
          <div className="font-mono text-2xl font-bold text-yellow">{filtered}</div>
          <div className="font-mono text-[10px] text-yellow-muted">PASSED</div>
        </div>
      </div>

      <div className="flex gap-6">
        <div>
          <span className="font-mono text-[10px] text-yellow-muted">DROPPED: </span>
          <span className="font-mono text-sm text-yellow">{found - filtered}</span>
        </div>
        <div>
          <span className="font-mono text-[10px] text-yellow-muted">TOKENS SAVED: </span>
          <span className="font-mono text-sm text-yellow">~{tokensSaved.toLocaleString()}</span>
        </div>
        <div>
          <span className="font-mono text-[10px] text-yellow-muted">TOKENS USED: </span>
          <span className="font-mono text-sm text-yellow">{(tokensUsed || 0).toLocaleString()}</span>
        </div>
      </div>

      <div className="mt-3 font-mono text-[10px] text-yellow-muted">
        Filters: raw_score &gt; 10 · title.length &gt; 20 · dedup · source weight &gt; 0.3
      </div>
    </div>
  );
}
