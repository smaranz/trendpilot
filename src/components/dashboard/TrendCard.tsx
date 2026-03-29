'use client';

import { useState } from 'react';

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

export function TrendCard({ signal }: { signal: Signal }) {
  const [feedback, setFeedback] = useState(signal.feedback);
  const [isHovering, setIsHovering] = useState(false);

  const sendFeedback = async (fb: string) => {
    setFeedback(fb);
    await fetch('/api/signals', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: signal.id, feedback: fb }),
    });
  };

  const sourceColors: Record<string, string> = {
    reddit: 'border-orange-500/50',
    hackernews: 'border-orange-400/50',
    google_trends: 'border-blue-400/50',
  };

  return (
    <div className={`bg-dark border border-yellow-dim p-4 card-glow transition-all ${sourceColors[signal.source] || ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-[10px] text-yellow-muted uppercase">{signal.source}</span>
            <span className="font-mono text-[10px] text-yellow-muted">|</span>
            <span className="font-mono text-[10px] text-yellow-muted">{signal.status}</span>
          </div>
          <h4 className="font-mono text-sm text-yellow font-bold truncate">{signal.title}</h4>
          <div className="flex items-center gap-4 mt-2">
            {signal.relevance_score !== null && (
              <span className="font-mono text-[10px] text-yellow-muted">
                REL: <span className="text-yellow">{signal.relevance_score}</span>
              </span>
            )}
            {signal.virality_score !== null && (
              <span className="font-mono text-[10px] text-yellow-muted">
                VIR: <span className="text-yellow">{signal.virality_score}</span>
              </span>
            )}
          </div>
        </div>

        {/* Video thumbnail */}
        {signal.video_url && (
          <div
            className="w-16 h-12 bg-black border border-yellow-dim relative cursor-pointer shrink-0"
            onMouseEnter={() => setIsHovering(true)}
            onMouseLeave={() => setIsHovering(false)}
          >
            {isHovering ? (
              <video src={signal.video_url} autoPlay muted loop className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-yellow text-lg">▶</div>
            )}
          </div>
        )}

        {/* Feedback buttons */}
        <div className="flex gap-1 shrink-0">
          <button
            onClick={() => sendFeedback('useful')}
            className={`w-8 h-8 flex items-center justify-center border text-sm transition-all ${
              feedback === 'useful' ? 'bg-yellow text-black border-yellow' : 'border-yellow-dim text-yellow-muted hover:text-yellow'
            }`}
          >
            👍
          </button>
          <button
            onClick={() => sendFeedback('not_useful')}
            className={`w-8 h-8 flex items-center justify-center border text-sm transition-all ${
              feedback === 'not_useful' ? 'bg-red-600 text-white border-red-600' : 'border-yellow-dim text-yellow-muted hover:text-yellow'
            }`}
          >
            👎
          </button>
        </div>
      </div>
    </div>
  );
}
