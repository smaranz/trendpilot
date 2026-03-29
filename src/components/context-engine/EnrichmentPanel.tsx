'use client';

import { useEffect, useState } from 'react';

type Signal = { id: string; title: string; relevance_score: number | null; context_snapshot: string | null; status: string };

export function EnrichmentPanel({ passed, filtered, threshold, cycleId }: { passed: number; filtered: number; threshold: number; cycleId: number | null }) {
  const [sample, setSample] = useState<Signal | null>(null);

  useEffect(() => {
    if (!cycleId) return;
    fetch(`/api/signals?cycle_id=${cycleId}&status=all&sort=relevance_score`, { cache: 'no-store' })
      .then(r => r.json())
      .then((signals: Signal[]) => {
        const enriched = signals.find((signal) =>
          ['briefed', 'video_researched', 'video_ready', 'video_failed'].includes(signal.status)
        );
        if (enriched) setSample(enriched);
      });
  }, [cycleId]);

  let snapshot: Record<string, unknown> | null = null;
  try {
    if (sample?.context_snapshot) snapshot = JSON.parse(sample.context_snapshot);
  } catch { /* ignore */ }

  return (
    <div className="bg-dark border border-yellow-dim p-5 ml-4 card-glow">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-8 h-8 bg-yellow text-black flex items-center justify-center font-mono font-bold text-sm -ml-9">2</div>
        <h3 className="font-mono text-sm font-bold text-yellow uppercase tracking-widest">Context Enrichment</h3>
        <span className="font-mono text-[10px] text-yellow-muted">LLM SCORING</span>
      </div>

      <div className="flex gap-6 mb-4">
        <div>
          <span className="font-mono text-[10px] text-yellow-muted">SCORED: </span>
          <span className="font-mono text-sm text-yellow">{filtered}</span>
        </div>
        <div>
          <span className="font-mono text-[10px] text-yellow-muted">PASSED: </span>
          <span className="font-mono text-sm text-yellow">{passed}</span>
        </div>
        <div>
          <span className="font-mono text-[10px] text-yellow-muted">THRESHOLD: </span>
          <span className="font-mono text-sm text-yellow">{threshold}</span>
        </div>
      </div>

      {sample && (
        <div className="grid grid-cols-2 gap-4">
          <div>
            <h4 className="font-mono text-[10px] text-yellow-muted uppercase mb-2">Raw Signal</h4>
            <div className="bg-dark-deep border border-yellow-dim p-3">
              <p className="font-mono text-xs text-yellow">&quot;{sample.title}&quot;</p>
              <p className="font-mono text-[10px] text-yellow-muted mt-1">Score: {sample.relevance_score}</p>
            </div>
          </div>
          <div>
            <h4 className="font-mono text-[10px] text-yellow-muted uppercase mb-2">Enriched Context</h4>
            <div className="bg-dark-deep border border-yellow-dim p-3 max-h-32 overflow-auto">
              {snapshot ? (
                <pre className="font-mono text-[10px] text-yellow whitespace-pre-wrap">
                  {JSON.stringify(snapshot, null, 2)}
                </pre>
              ) : (
                <p className="font-mono text-[10px] text-yellow-muted">No context snapshot</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
