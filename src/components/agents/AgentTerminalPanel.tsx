'use client';

import type { AgentRuntimeSnapshot } from '@/lib/agent-monitor';

function formatTime(value: string | null) {
  if (!value) {
    return 'n/a';
  }

  return new Date(value).toLocaleTimeString();
}

export function AgentTerminalPanel({ agent }: { agent: AgentRuntimeSnapshot | null }) {
  if (!agent) {
    return (
      <div className="bg-dark border border-yellow-dim p-5">
        <p className="font-mono text-sm text-yellow-muted">Select an agent to inspect its terminal session.</p>
      </div>
    );
  }

  const output = agent.terminal.output.join('\n').trim();

  return (
    <div className="bg-dark border border-yellow-dim overflow-hidden">
      <div className="border-b border-yellow/10 px-5 py-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-mono text-sm text-yellow font-bold uppercase">
            {agent.name} Terminal
          </h3>
          <p className="font-mono text-[10px] text-yellow-muted mt-1">
            {agent.terminal.command || 'No command running'}
          </p>
        </div>
        <span className="font-mono text-[10px] text-yellow-muted uppercase">
          {agent.terminal.state}
        </span>
      </div>

      <div className="p-5 space-y-4">
        <div className="border border-yellow/10 bg-black/80 min-h-[260px] max-h-[360px] overflow-auto p-4">
          {output ? (
            <pre className="font-mono text-[11px] text-green-300 whitespace-pre-wrap break-words">
              {output}
            </pre>
          ) : (
            <p className="font-mono text-sm text-yellow-muted">
              {agent.terminal.note || 'No terminal output yet.'}
            </p>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="border border-yellow/10 bg-dark-deep p-3">
            <p className="font-mono text-[10px] text-yellow-muted uppercase mb-2">Working Directory</p>
            <p className="font-mono text-xs text-yellow break-all">{agent.terminal.cwd || 'n/a'}</p>
          </div>

          <div className="border border-yellow/10 bg-dark-deep p-3">
            <p className="font-mono text-[10px] text-yellow-muted uppercase mb-2">Last Updated</p>
            <p className="font-mono text-xs text-yellow">{formatTime(agent.terminal.lastUpdated || agent.lastUpdated)}</p>
          </div>

          <div className="border border-yellow/10 bg-dark-deep p-3">
            <p className="font-mono text-[10px] text-yellow-muted uppercase mb-2">Exit Code</p>
            <p className="font-mono text-xs text-yellow">{agent.terminal.exitCode ?? 'n/a'}</p>
          </div>

          <div className="border border-yellow/10 bg-dark-deep p-3">
            <p className="font-mono text-[10px] text-yellow-muted uppercase mb-2">Terminal Note</p>
            <p className="font-mono text-xs text-yellow-muted leading-relaxed">
              {agent.terminal.note || 'No terminal note available.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
