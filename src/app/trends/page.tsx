'use client';

import { useEffect, useState } from 'react';

type Signal = {
  id: string;
  title: string;
  source: string;
  url: string | null;
  raw_score: number;
  relevance_score: number | null;
  virality_score: number | null;
  content_brief: string | null;
  video_research: string | null;
  video_generation_model: string | null;
  video_url: string | null;
  status: string;
  feedback: string | null;
  context_snapshot: string | null;
};

function formatJson(value: string | null, fallback: string) {
  if (!value) {
    return fallback;
  }

  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

export default function TrendsPage() {
  const [signals, setSignals] = useState<Signal[]>([]);
  const [filter, setFilter] = useState('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/signals?status=${filter}&sort=relevance_score`, { cache: 'no-store' })
      .then(r => r.json())
      .then(setSignals)
      .catch(console.error);
  }, [filter]);

  const sendFeedback = async (id: string, fb: string) => {
    await fetch('/api/signals', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, feedback: fb }),
    });
    setSignals(prev => prev.map(s => s.id === id ? { ...s, feedback: fb } : s));
  };

  const tabs = ['all', 'scored', 'briefed', 'video_researched', 'video_ready', 'video_failed', 'dismissed'];

  return (
    <div className="space-y-6">
      <h2 className="font-mono text-2xl font-bold text-yellow">TRENDS</h2>

      {/* Filter tabs */}
      <div className="flex gap-2">
        {tabs.map(t => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`font-mono text-xs px-3 py-1.5 border transition-all uppercase ${
              filter === t ? 'bg-yellow text-black border-yellow font-bold' : 'border-yellow-dim text-yellow-muted hover:text-yellow'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="border border-yellow-dim">
        <div className="grid grid-cols-[1fr_100px_80px_80px_80px_80px] gap-0 bg-dark-deep border-b border-yellow-dim">
          <div className="p-3 font-mono text-[10px] text-yellow-muted uppercase">Title</div>
          <div className="p-3 font-mono text-[10px] text-yellow-muted uppercase">Source</div>
          <div className="p-3 font-mono text-[10px] text-yellow-muted uppercase">Raw</div>
          <div className="p-3 font-mono text-[10px] text-yellow-muted uppercase">Rel</div>
          <div className="p-3 font-mono text-[10px] text-yellow-muted uppercase">Vir</div>
          <div className="p-3 font-mono text-[10px] text-yellow-muted uppercase">Feedback</div>
        </div>

        {signals.map(s => (
          <div key={s.id}>
            <div
              className="grid grid-cols-[1fr_100px_80px_80px_80px_80px] gap-0 border-b border-yellow-dim hover:bg-yellow/5 cursor-pointer transition-all"
              onClick={() => setExpandedId(expandedId === s.id ? null : s.id)}
            >
              <div className="p-3 font-mono text-sm text-yellow truncate">{s.title}</div>
              <div className="p-3 font-mono text-xs text-yellow-muted">{s.source}</div>
              <div className="p-3 font-mono text-xs text-yellow-muted">{s.raw_score}</div>
              <div className="p-3 font-mono text-xs text-yellow">{s.relevance_score ?? '—'}</div>
              <div className="p-3 font-mono text-xs text-yellow">{s.virality_score ?? '—'}</div>
              <div className="p-3 flex gap-1">
                <button onClick={e => { e.stopPropagation(); sendFeedback(s.id, 'useful'); }}
                  className={`text-xs ${s.feedback === 'useful' ? 'text-yellow' : 'text-yellow-muted'}`}>👍</button>
                <button onClick={e => { e.stopPropagation(); sendFeedback(s.id, 'not_useful'); }}
                  className={`text-xs ${s.feedback === 'not_useful' ? 'text-red-500' : 'text-yellow-muted'}`}>👎</button>
              </div>
            </div>

            {/* Expanded row */}
            {expandedId === s.id && (
              <div className="bg-dark-deep border-b border-yellow-dim p-4 flex gap-6">
                <div className="flex-1">
                  <h4 className="font-mono text-xs text-yellow-muted uppercase mb-2">Content Brief</h4>
                  <pre className="font-mono text-xs text-yellow whitespace-pre-wrap">
                    {formatJson(s.content_brief, 'No brief generated yet.')}
                  </pre>
                  {s.context_snapshot && (
                    <>
                      <h4 className="font-mono text-xs text-yellow-muted uppercase mt-4 mb-2">Context Snapshot</h4>
                      <pre className="font-mono text-[10px] text-yellow-muted whitespace-pre-wrap">
                        {formatJson(s.context_snapshot, 'No context snapshot available.')}
                      </pre>
                    </>
                  )}
                  {s.video_research && (
                    <>
                      <div className="flex items-center justify-between mt-4 mb-2">
                        <h4 className="font-mono text-xs text-yellow-muted uppercase">Video Swarm Research</h4>
                        {s.video_generation_model && (
                          <span className="font-mono text-[10px] text-yellow-muted">{s.video_generation_model}</span>
                        )}
                      </div>
                      <pre className="font-mono text-[10px] text-yellow-muted whitespace-pre-wrap">
                        {formatJson(s.video_research, 'No video research artifact stored.')}
                      </pre>
                    </>
                  )}
                </div>
                {s.video_url && (
                  <div className="w-64 shrink-0">
                    <h4 className="font-mono text-xs text-yellow-muted uppercase mb-2">Video Teaser</h4>
                    <video src={s.video_url} controls className="w-full border border-yellow-dim" />
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        {signals.length === 0 && (
          <div className="p-8 text-center font-mono text-sm text-yellow-muted">
            No signals found. Run a scan cycle to get started.
          </div>
        )}
      </div>
    </div>
  );
}
