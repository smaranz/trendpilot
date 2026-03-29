'use client';

import { useEffect, useState } from 'react';
import { SelectionPanel } from '@/components/context-engine/SelectionPanel';
import { EnrichmentPanel } from '@/components/context-engine/EnrichmentPanel';
import { MemoryPanel } from '@/components/context-engine/MemoryPanel';
import { EvolutionPanel } from '@/components/context-engine/EvolutionPanel';

type Cycle = { id: number; signals_found: number; signals_pre_filtered: number; signals_passed: number; hit_rate: number | null; threshold_used: number | null; context_tokens_used: number | null; status: string };
type EvolutionEntry = { id: string; cycle_id: number; change_type: string; old_value: string; new_value: string; reason: string; created_at: string };

export default function ContextPage() {
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [selectedCycle, setSelectedCycle] = useState<number | null>(null);
  const [evolution, setEvolution] = useState<EvolutionEntry[]>([]);

  useEffect(() => {
    fetch('/api/cycles').then(r => r.json()).then(c => {
      setCycles(c);
      if (c.length > 0) setSelectedCycle(c[0].id);
    });
    fetch('/api/evolution').then(r => r.json()).then(setEvolution);
  }, []);

  const cycle = cycles.find(c => c.id === selectedCycle);
  const cycleEvolution = evolution.filter(e => e.cycle_id === selectedCycle);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-mono text-2xl font-bold text-yellow">CONTEXT ENGINE</h2>
        <select
          value={selectedCycle ?? ''}
          onChange={e => setSelectedCycle(Number(e.target.value))}
          className="bg-dark border border-yellow-dim text-yellow font-mono text-sm px-3 py-1.5"
        >
          {cycles.map(c => (
            <option key={c.id} value={c.id}>Cycle #{c.id} — {c.status}</option>
          ))}
        </select>
      </div>

      {/* 4 Vertical Panels with connection lines */}
      <div className="relative space-y-4">
        {/* Connection line */}
        <div className="absolute left-8 top-0 bottom-0 w-0.5 bg-gradient-to-b from-yellow via-yellow-muted to-yellow-dim z-0" />

        <div className="relative z-10">
          <SelectionPanel
            found={cycle?.signals_found ?? 0}
            filtered={cycle?.signals_pre_filtered ?? 0}
            tokensUsed={cycle?.context_tokens_used ?? 0}
          />
        </div>

        <div className="relative z-10">
          <EnrichmentPanel
            passed={cycle?.signals_passed ?? 0}
            filtered={cycle?.signals_pre_filtered ?? 0}
            threshold={cycle?.threshold_used ?? 0}
            cycleId={selectedCycle}
          />
        </div>

        <div className="relative z-10">
          <MemoryPanel cycles={cycles} />
        </div>

        <div className="relative z-10">
          <EvolutionPanel entries={cycleEvolution} />
        </div>
      </div>
    </div>
  );
}
