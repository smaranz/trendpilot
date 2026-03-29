'use client';

import { useEffect, useState } from 'react';
import { StatCard } from './StatCard';
import { HitRateChart } from './HitRateChart';
import { SourceWeightsChart } from './SourceWeightsChart';
import { TrendCard } from './TrendCard';

type Signal = {
  id: string;
  title: string;
  source: string;
  relevance_score: number | null;
  virality_score: number | null;
  feedback: string | null;
  video_url: string | null;
  status: string;
};

type Cycle = {
  id: number;
  hit_rate: number | null;
  signals_passed: number;
  signals_found: number;
  threshold_used: number | null;
};

export function DashboardClient() {
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [signals, setSignals] = useState<Signal[]>([]);
  const [weights, setWeights] = useState<Record<string, number>>({});

  useEffect(() => {
    let isMounted = true;

    const load = async () => {
      const [c, s, cfg] = await Promise.all([
        fetch('/api/cycles', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/signals?sort=created_at', { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/config', { cache: 'no-store' }).then((r) => r.json()),
      ]);

      if (!isMounted) {
        return;
      }

      setCycles(c);
      setSignals(s);
      setWeights(cfg.source_weights || {});
    };

    load().catch(console.error);
    const intervalId = window.setInterval(() => {
      load().catch(console.error);
    }, 5000);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const trackedSignals = signals.length;
  const reviewedSignals = signals.filter(s => s.feedback);
  const reviewedCount = reviewedSignals.length;
  const usefulCount = reviewedSignals.filter(s => s.feedback === 'useful').length;
  const activeStatuses = new Set(['scored', 'briefed', 'video_researched', 'video_ready']);
  const activeSignals = signals.filter(s => activeStatuses.has(s.status)).length;
  const readySignals = signals
    .filter(s => s.status === 'video_ready' && Boolean(s.video_url))
    .slice(0, 3);

  const recentSignals = signals
    .filter(s => activeStatuses.has(s.status))
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-mono text-2xl font-bold text-yellow">DASHBOARD</h2>
        <span className="font-mono text-xs text-yellow-muted">
          <span className="pulse-dot inline-block w-1.5 h-1.5 rounded-full bg-yellow mr-1" />
          LIVE
        </span>
      </div>

      <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-yellow-muted">
        Internal pipeline metrics only. No YouTube or public-platform analytics are connected here.
      </p>

      {/* Stat Cards */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard label="Signals" value={trackedSignals} sub="Tracked by TrendPilot" />
        <StatCard label="Reviewed" value={reviewedCount} sub="Signals you rated" />
        <StatCard label="Useful" value={usefulCount} sub="Marked useful by you" />
        <StatCard label="Active" value={activeSignals} sub="Past scoring and in play" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-2 gap-4">
        <HitRateChart cycles={cycles} />
        <SourceWeightsChart weights={weights} />
      </div>

      <div>
        <h3 className="font-mono text-sm text-yellow-muted uppercase tracking-widest mb-3">Latest Renders</h3>
        <div className="space-y-2">
          {readySignals.length > 0 ? (
            readySignals.map(s => <TrendCard key={s.id} signal={s} />)
          ) : (
            <p className="font-mono text-sm text-yellow-muted text-center py-8">
              No completed videos yet.
            </p>
          )}
        </div>
      </div>

      {/* Recent Trends */}
      <div>
        <h3 className="font-mono text-sm text-yellow-muted uppercase tracking-widest mb-3">Recent Trends</h3>
        <div className="space-y-2">
          {recentSignals.length > 0 ? (
            recentSignals.map(s => <TrendCard key={s.id} signal={s} />)
          ) : (
            <p className="font-mono text-sm text-yellow-muted text-center py-8">
              No signals yet. Run a scan cycle to get started.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
