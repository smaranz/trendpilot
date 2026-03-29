'use client';

import Image from 'next/image';
import type { AgentRuntimeSnapshot } from '@/lib/agent-monitor';

function formatTime(value: string | null) {
  if (!value) {
    return 'n/a';
  }

  return new Date(value).toLocaleTimeString();
}

export function AgentBrowserPanel({ agent }: { agent: AgentRuntimeSnapshot | null }) {
  if (!agent) {
    return (
      <div className="bg-dark border border-yellow-dim p-5">
        <p className="font-mono text-sm text-yellow-muted">Select an agent to inspect its browser session.</p>
      </div>
    );
  }

  const hasPreview = Boolean(agent.browser.previewUrl);

  return (
    <div className="bg-dark border border-yellow-dim overflow-hidden">
      <div className="border-b border-yellow/10 px-5 py-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-mono text-sm text-yellow font-bold uppercase">
            {agent.name} Browser
          </h3>
          <p className="font-mono text-[10px] text-yellow-muted mt-1">
            {agent.currentAction || 'Waiting for work'}
          </p>
        </div>
        <span className="font-mono text-[10px] text-yellow-muted uppercase">
          {agent.browser.mode}
        </span>
      </div>

      <div className="p-5 space-y-4">
        {hasPreview ? (
          <div className="border border-yellow/10 bg-black overflow-hidden">
            <Image
              src={agent.browser.previewUrl ?? ''}
              alt={`${agent.name} browser preview`}
              width={1280}
              height={720}
              unoptimized
              className="w-full h-auto block"
            />
          </div>
        ) : (
          <div className="border border-yellow/10 bg-dark-deep min-h-[220px] flex items-center justify-center">
            <p className="font-mono text-sm text-yellow-muted">
              {agent.browser.note || 'No browser preview yet.'}
            </p>
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-2">
          <div className="border border-yellow/10 bg-dark-deep p-3">
            <p className="font-mono text-[10px] text-yellow-muted uppercase mb-2">Current Signal</p>
            <p className="font-mono text-xs text-yellow">{agent.signalTitle || 'None'}</p>
          </div>

          <div className="border border-yellow/10 bg-dark-deep p-3">
            <p className="font-mono text-[10px] text-yellow-muted uppercase mb-2">Last Updated</p>
            <p className="font-mono text-xs text-yellow">{formatTime(agent.browser.lastUpdated || agent.lastUpdated)}</p>
          </div>

          <div className="border border-yellow/10 bg-dark-deep p-3">
            <p className="font-mono text-[10px] text-yellow-muted uppercase mb-2">Provider</p>
            <p className="font-mono text-xs text-yellow">
              {agent.browser.provider || 'n/a'}
              {agent.browser.profile ? ` / ${agent.browser.profile}` : ''}
            </p>
          </div>

          <div className="border border-yellow/10 bg-dark-deep p-3">
            <p className="font-mono text-[10px] text-yellow-muted uppercase mb-2">Target</p>
            <p className="font-mono text-xs text-yellow break-all">{agent.browser.targetId || 'n/a'}</p>
          </div>

          <div className="border border-yellow/10 bg-dark-deep p-3 md:col-span-2">
            <p className="font-mono text-[10px] text-yellow-muted uppercase mb-2">Page Title</p>
            <p className="font-mono text-xs text-yellow break-words">{agent.browser.title || 'No page title yet.'}</p>
          </div>

          <div className="border border-yellow/10 bg-dark-deep p-3 md:col-span-2">
            <p className="font-mono text-[10px] text-yellow-muted uppercase mb-2">URL</p>
            {agent.browser.url ? (
              <a
                href={agent.browser.url}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-xs text-yellow break-all hover:underline"
              >
                {agent.browser.url}
              </a>
            ) : (
              <p className="font-mono text-xs text-yellow-muted">No external page open.</p>
            )}
          </div>

          <div className="border border-yellow/10 bg-dark-deep p-3 md:col-span-2">
            <p className="font-mono text-[10px] text-yellow-muted uppercase mb-2">Browser Note</p>
            <p className="font-mono text-xs text-yellow-muted leading-relaxed">
              {agent.browser.note || agent.details || 'No browser note available.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
