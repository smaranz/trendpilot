'use client';

import { useEffect, useMemo, useState } from 'react';

type VideoSignal = {
  id: string;
  title: string;
  source: string;
  content_brief: string | null;
  video_url: string | null;
  video_narration_url: string | null;
  video_prompt: string | null;
  video_research: string | null;
  video_generation_model: string | null;
  relevance_score: number | null;
  virality_score: number | null;
  status: string;
  created_at: string;
};

type StudioSynthesis = {
  consensus?: string;
  concept_explainer?: string;
  opening_frame?: string;
  beat_sheet?: string[];
  visual_style?: string;
  narration_hook?: string;
  on_screen_text?: string;
  narration_script?: string;
  cta?: string;
  video_prompt?: string;
  safety_notes?: string;
};

type StudioBrief = {
  titles?: string[];
  points?: string[];
  why_now?: string;
  narration_script?: string;
};

function parseSynthesis(videoResearch: string | null): StudioSynthesis {
  if (!videoResearch) {
    return {};
  }

  try {
    const parsed = JSON.parse(videoResearch) as { synthesis?: StudioSynthesis };
    return parsed?.synthesis && typeof parsed.synthesis === 'object' ? parsed.synthesis : {};
  } catch {
    return {};
  }
}

function parseBrief(contentBrief: string | null): StudioBrief {
  if (!contentBrief) {
    return {};
  }

  try {
    const parsed = JSON.parse(contentBrief) as StudioBrief;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function formatTime(value: string) {
  return new Date(value).toLocaleString();
}

function sourceTone(source: string) {
  if (source === 'reddit') return 'border-orange-500/30 text-orange-300';
  if (source === 'google_trends') return 'border-sky-500/30 text-sky-300';
  if (source === 'hackernews') return 'border-amber-500/30 text-amber-300';
  return 'border-yellow/20 text-yellow';
}

function isStudioSignal(signal: VideoSignal) {
  return ['briefed', 'video_researched', 'video_ready', 'video_failed'].includes(signal.status) || Boolean(signal.video_url);
}

function studioSignalRank(signal: VideoSignal) {
  if (signal.video_url || signal.status === 'video_ready') return 0;
  if (signal.status === 'video_researched') return 1;
  if (signal.status === 'video_failed') return 2;
  return 3;
}

function sortStudioSignals(signals: VideoSignal[]) {
  return [...signals].sort((left, right) => {
    const rankDiff = studioSignalRank(left) - studioSignalRank(right);
    if (rankDiff !== 0) {
      return rankDiff;
    }

    const createdDiff = new Date(right.created_at).getTime() - new Date(left.created_at).getTime();
    if (createdDiff !== 0) {
      return createdDiff;
    }

    const relevanceDiff = (right.relevance_score ?? 0) - (left.relevance_score ?? 0);
    if (relevanceDiff !== 0) {
      return relevanceDiff;
    }

    return left.title.localeCompare(right.title);
  });
}

export default function StudioPage() {
  const [signals, setSignals] = useState<VideoSignal[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [makingVideoId, setMakingVideoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSignals = async () => {
    const response = await fetch('/api/signals?sort=created_at', { cache: 'no-store' });
    const all = await response.json() as VideoSignal[];
    const studioSignals = sortStudioSignals(all.filter(isStudioSignal));
    setSignals(studioSignals);
    setSelectedId((current) => current && studioSignals.some((signal) => signal.id === current)
      ? current
      : studioSignals.find((signal) => Boolean(signal.video_url))?.id || studioSignals[0]?.id || null);
  };

  useEffect(() => {
    loadSignals().catch(console.error);
  }, []);

  const triggerRender = async (signalId: string) => {
    try {
      setError(null);
      setMakingVideoId(signalId);
      const response = await fetch('/api/studio/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signalId }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.details || payload?.error || 'Render failed.');
      }

      await loadSignals();
      setSelectedId(signalId);
    } catch (renderError) {
      setError(renderError instanceof Error ? renderError.message : String(renderError));
    } finally {
      setMakingVideoId(null);
    }
  };

  const selected = useMemo(
    () => signals.find((signal) => signal.id === selectedId) ?? null,
    [selectedId, signals]
  );
  const selectedSynthesis = parseSynthesis(selected?.video_research ?? null);
  const selectedBrief = parseBrief(selected?.content_brief ?? null);
  const latestRender = signals.find((signal) => Boolean(signal.video_url)) ?? signals[0];
  const totalRendered = signals.filter((signal) => Boolean(signal.video_url)).length;
  const totalBriefed = signals.filter((signal) => signal.status === 'briefed').length;

  return (
    <div className="flex flex-col gap-6 h-full">
      <div className="flex items-end justify-between gap-6">
        <div className="space-y-2">
          <p className="font-mono text-[10px] text-yellow-muted uppercase tracking-[0.35em]">Editorial Control Room</p>
          <h2 className="font-mono text-2xl font-bold text-yellow">VIDEO STUDIO</h2>
          <p className="max-w-2xl font-mono text-xs leading-relaxed text-yellow/70">
            Pick any briefed signal, launch the five-agent Claude Opus 4.6 production room for that exact story, and
            review the resulting Remotion render, full narration script, and ElevenLabs voice track in one place.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="border border-yellow-dim bg-dark-deep px-4 py-3">
            <p className="font-mono text-[10px] uppercase text-yellow-muted">Ready To Render</p>
            <p className="font-mono text-2xl font-bold text-yellow">{totalBriefed}</p>
          </div>
          <div className="border border-yellow-dim bg-dark-deep px-4 py-3">
            <p className="font-mono text-[10px] uppercase text-yellow-muted">Rendered</p>
            <p className="font-mono text-2xl font-bold text-yellow">{totalRendered}</p>
          </div>
          <div className="border border-yellow-dim bg-dark-deep px-4 py-3">
            <p className="font-mono text-[10px] uppercase text-yellow-muted">Latest</p>
            <p className="font-mono text-xs font-bold text-yellow">
              {latestRender ? new Date(latestRender.created_at).toLocaleDateString() : '—'}
            </p>
          </div>
        </div>
      </div>

      {signals.length === 0 ? (
        <div className="border border-yellow-dim bg-dark p-12 text-center card-glow">
          <p className="font-mono text-4xl mb-4">🎬</p>
          <p className="font-mono text-sm text-yellow">No studio-ready signals yet.</p>
          <p className="font-mono text-xs text-yellow-muted mt-2">
            Run a scan cycle to generate strategist briefs, then choose a signal here to make a narrated video.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)] flex-1 min-h-0">
          <div className="space-y-3 overflow-y-auto pr-1">
            {signals.map((signal) => {
              const active = signal.id === selectedId;
              return (
                <button
                  key={signal.id}
                  onClick={() => setSelectedId(signal.id)}
                  className={`w-full overflow-hidden border text-left transition-all ${
                    active
                      ? 'border-yellow bg-yellow/8 shadow-[0_0_0_1px_rgba(255,214,0,0.2)]'
                      : 'border-yellow-dim bg-dark hover:border-yellow/30'
                  }`}
                >
                  <div className="aspect-[9/16] bg-black flex items-center justify-center">
                    {signal.video_url ? (
                      <video
                        src={signal.video_url}
                        muted
                        playsInline
                        loop
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="px-6 text-center">
                        <p className="font-mono text-sm text-yellow">READY FOR PRODUCTION</p>
                        <p className="mt-2 font-mono text-[10px] uppercase text-yellow-muted">
                          Claude Opus 4.6 + Remotion + ElevenLabs
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="space-y-3 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className={`border px-2 py-1 font-mono text-[10px] uppercase ${sourceTone(signal.source)}`}>
                        {signal.source.replace('_', ' ')}
                      </span>
                      <span className="font-mono text-[10px] uppercase text-yellow-muted">{signal.status}</span>
                    </div>
                    <p className="font-mono text-sm font-bold leading-relaxed text-yellow">{signal.title}</p>
                    <p className="font-mono text-[10px] text-yellow-muted">{formatTime(signal.created_at)}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {selected ? (
            <div className="space-y-4">
              <div className="overflow-hidden border border-yellow-dim bg-dark card-glow">
                {selected.video_url ? (
                  <video
                    key={selected.video_url}
                    src={selected.video_url}
                    controls
                    autoPlay
                    loop
                    playsInline
                    className="w-full aspect-[9/16] bg-black object-contain"
                  />
                ) : (
                  <div className="flex aspect-[9/16] items-center justify-center bg-black px-8 text-center">
                    <div>
                      <p className="font-mono text-sm text-yellow">No render yet for this signal.</p>
                      <p className="mt-2 font-mono text-[10px] uppercase text-yellow-muted">
                        Launch the five-agent Opus room to generate the script, ElevenLabs voiceover, and Remotion render.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_360px]">
                <div className="space-y-4">
                  <div className="border border-yellow-dim bg-dark p-5 card-glow">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className={`border px-2 py-1 font-mono text-[10px] uppercase ${sourceTone(selected.source)}`}>
                        {selected.source.replace('_', ' ')}
                      </span>
                      <span className="font-mono text-[10px] uppercase text-yellow-muted">{selected.status}</span>
                      {selected.video_generation_model ? (
                        <span className="font-mono text-[10px] uppercase text-yellow-muted">{selected.video_generation_model}</span>
                      ) : null}
                      <span className="font-mono text-[10px] uppercase text-yellow-muted">
                        {selected.video_narration_url ? 'ElevenLabs narration attached' : 'ElevenLabs narration on render'}
                      </span>
                    </div>
                    <h3 className="mt-4 font-mono text-xl font-bold leading-tight text-yellow">{selected.title}</h3>
                    <p className="mt-3 font-mono text-sm leading-relaxed text-yellow/80">
                      {selectedSynthesis.consensus || selectedSynthesis.concept_explainer || 'No stored concept summary.'}
                    </p>
                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      <button
                        onClick={() => triggerRender(selected.id)}
                        disabled={makingVideoId === selected.id}
                        className="border border-yellow bg-yellow px-4 py-2 font-mono text-xs font-bold text-black disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {makingVideoId === selected.id
                          ? 'RENDERING...'
                          : selected.video_url
                            ? 'REMAKE VIDEO'
                            : 'MAKE VIDEO'}
                      </button>
                      <span className="font-mono text-[10px] uppercase text-yellow-muted">
                        Selected signal workflow: Opus room to full script to ElevenLabs to Remotion
                      </span>
                    </div>
                    {error ? (
                      <p className="mt-3 font-mono text-xs text-red-300">{error}</p>
                    ) : null}
                  </div>

                  <div className="border border-yellow-dim bg-dark p-5 card-glow">
                    <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-yellow-muted">Narration Script</p>
                    <p className="mt-3 font-mono text-sm leading-7 text-yellow/80">
                      {selectedSynthesis.narration_script || 'No narration script stored for this render.'}
                    </p>
                    {selected.video_narration_url ? (
                      <audio controls className="mt-4 w-full" src={selected.video_narration_url} />
                    ) : null}
                  </div>

                  <div className="border border-yellow-dim bg-dark p-5 card-glow">
                    <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-yellow-muted">Render Brief</p>
                    <pre className="mt-3 whitespace-pre-wrap font-mono text-xs leading-6 text-yellow/75">
                      {selected.video_prompt || selectedSynthesis.video_prompt || 'No stored video brief.'}
                    </pre>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="border border-yellow bg-dark p-5 card-glow">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-yellow">Private Editorial View</p>
                      <span className="font-mono text-[10px] uppercase text-yellow-muted">Internal only</span>
                    </div>
                    <div className="mt-4 space-y-3 font-mono text-xs leading-6 text-yellow/80">
                      <p><span className="text-yellow-muted">Hook:</span> {selectedSynthesis.narration_hook || selectedBrief.titles?.[0] || selected.title}</p>
                      <p><span className="text-yellow-muted">Why now:</span> {selectedBrief.why_now || selectedSynthesis.consensus || '—'}</p>
                      <p><span className="text-yellow-muted">Opening frame:</span> {selectedSynthesis.opening_frame || '—'}</p>
                      <p><span className="text-yellow-muted">Overlay:</span> {selectedSynthesis.on_screen_text || '—'}</p>
                      <p><span className="text-yellow-muted">CTA:</span> {selectedSynthesis.cta || '—'}</p>
                    </div>
                  </div>

                  <div className="border border-yellow-dim bg-dark p-5 card-glow">
                    <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-yellow-muted">Signal Scores</p>
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div className="border border-yellow/10 bg-dark-deep p-3">
                        <p className="font-mono text-[10px] uppercase text-yellow-muted">Relevance</p>
                        <p className="mt-2 font-mono text-xl font-bold text-yellow">{selected.relevance_score ?? '—'}</p>
                      </div>
                      <div className="border border-yellow/10 bg-dark-deep p-3">
                        <p className="font-mono text-[10px] uppercase text-yellow-muted">Virality</p>
                        <p className="mt-2 font-mono text-xl font-bold text-yellow">{selected.virality_score ?? '—'}</p>
                      </div>
                    </div>
                  </div>

                  <div className="border border-yellow-dim bg-dark p-5 card-glow">
                    <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-yellow-muted">Beat Sheet</p>
                    <div className="mt-4 space-y-3">
                      {(selectedSynthesis.beat_sheet ?? []).length > 0 ? (
                        selectedSynthesis.beat_sheet?.map((beat, index) => (
                          <div key={`${beat}-${index}`} className="border border-yellow/10 bg-dark-deep p-3">
                            <p className="font-mono text-[10px] uppercase text-yellow-muted">Beat {index + 1}</p>
                            <p className="mt-2 font-mono text-xs leading-6 text-yellow/80">{beat}</p>
                          </div>
                        ))
                      ) : (
                        <p className="font-mono text-xs text-yellow-muted">No beat sheet stored.</p>
                      )}
                    </div>
                  </div>

                  <div className="border border-yellow-dim bg-dark p-5 card-glow">
                    <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-yellow-muted">Direction</p>
                    <div className="mt-4 space-y-3 font-mono text-xs leading-6 text-yellow/75">
                      <p><span className="text-yellow-muted">Opening:</span> {selectedSynthesis.opening_frame || '—'}</p>
                      <p><span className="text-yellow-muted">Overlay:</span> {selectedSynthesis.on_screen_text || '—'}</p>
                      <p><span className="text-yellow-muted">Style:</span> {selectedSynthesis.visual_style || '—'}</p>
                      <p><span className="text-yellow-muted">CTA:</span> {selectedSynthesis.cta || '—'}</p>
                      <p><span className="text-yellow-muted">Narration:</span> {selected.video_narration_url ? 'ElevenLabs voice track attached' : 'Will use ElevenLabs when the render runs with ELEVENLABS_API_KEY.'}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
