'use client';

import { useEffect, useState } from 'react';

export default function SettingsPage() {
  const [config, setConfig] = useState<{
    niche: string;
    niche_keywords: string[];
    relevance_threshold: number;
    source_weights: Record<string, number>;
    context_rules: string[];
  } | null>(null);
  const [saving, setSaving] = useState(false);


  useEffect(() => {
    fetch('/api/config').then(r => r.json()).then(setConfig);
  }, []);

  const save = async () => {
    if (!config) return;
    setSaving(true);
    await fetch('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    setSaving(false);
  };



  const resetLearning = async () => {
    if (!config) return;
    await fetch('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        relevance_threshold: 40,
        source_weights: { reddit: 0.8 },
        context_rules: [],
      }),
    });
    window.location.reload();
  };

  if (!config) return <div className="text-yellow-muted font-mono">Loading...</div>;

  return (
    <div className="space-y-8 max-w-2xl">
      <h2 className="font-mono text-2xl font-bold text-yellow">SETTINGS</h2>

      {/* Niche */}
      <div className="space-y-2">
        <label className="font-mono text-xs text-yellow-muted uppercase">Creator Niche</label>
        <input
          value={config.niche}
          onChange={e => setConfig({ ...config, niche: e.target.value })}
          className="w-full bg-dark border border-yellow-dim text-yellow font-mono text-sm px-3 py-2 focus:border-yellow outline-none"
        />
      </div>

      {/* Keywords */}
      <div className="space-y-2">
        <label className="font-mono text-xs text-yellow-muted uppercase">Niche Keywords (comma-separated)</label>
        <input
          value={config.niche_keywords.join(', ')}
          onChange={e => setConfig({ ...config, niche_keywords: e.target.value.split(',').map(k => k.trim()).filter(Boolean) })}
          className="w-full bg-dark border border-yellow-dim text-yellow font-mono text-sm px-3 py-2 focus:border-yellow outline-none"
        />
      </div>

      {/* Threshold */}
      <div className="space-y-2">
        <label className="font-mono text-xs text-yellow-muted uppercase">
          Relevance Threshold: <span className="text-yellow">{config.relevance_threshold}</span>
        </label>
        <input
          type="range"
          min="10"
          max="95"
          value={config.relevance_threshold}
          onChange={e => setConfig({ ...config, relevance_threshold: Number(e.target.value) })}
          className="w-full accent-yellow"
        />
      </div>

      {/* Source Weights */}
      <div className="space-y-3">
        <label className="font-mono text-xs text-yellow-muted uppercase">Source Weights</label>
        {Object.entries(config.source_weights).map(([src, w]) => (
          <div key={src} className="flex items-center gap-4">
            <span className="font-mono text-sm text-yellow w-32">{src}</span>
            <input
              type="range"
              min="0"
              max="100"
              value={w * 100}
              onChange={e => setConfig({
                ...config,
                source_weights: { ...config.source_weights, [src]: Number(e.target.value) / 100 }
              })}
              className="flex-1 accent-yellow"
            />
            <span className="font-mono text-xs text-yellow-muted w-12">{(w * 100).toFixed(0)}%</span>
          </div>
        ))}
      </div>

      {/* Rules */}
      <div className="space-y-2">
        <label className="font-mono text-xs text-yellow-muted uppercase">Learner-Generated Rules</label>
        {config.context_rules.length > 0 ? (
          <div className="space-y-2">
            {config.context_rules.map((rule, i) => (
              <div key={i} className="flex items-center gap-2 bg-dark border border-yellow-dim p-2">
                <span className="font-mono text-xs text-yellow flex-1">{rule}</span>
                <button
                  onClick={() => setConfig({ ...config, context_rules: config.context_rules.filter((_, j) => j !== i) })}
                  className="text-yellow-muted hover:text-red-400 font-mono text-xs"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="font-mono text-xs text-yellow-muted">No rules generated yet.</p>
        )}
      </div>

      {/* Actions */}
      <div className="flex gap-4 pt-4 border-t border-yellow-dim">
        <button onClick={save} disabled={saving}
          className="bg-yellow text-black font-mono font-bold text-sm px-6 py-2 hover:bg-yellow/90 disabled:opacity-50">
          {saving ? 'SAVING...' : 'SAVE SETTINGS'}
        </button>

        <button onClick={resetLearning}
          className="border border-yellow-dim text-yellow-muted font-mono text-sm px-6 py-2 hover:border-red-400 hover:text-red-400">
          RESET LEARNING
        </button>
      </div>
    </div>
  );
}
