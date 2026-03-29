'use client';

import { getAgentDescriptor } from '@/lib/agents/catalog';

type AgentLog = { id: string; agent_name: string; action: string; context_layer: string | null; details: string | null; cycle_id: number | null; created_at: string };

const layerColors: Record<string, string> = {
  selection: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  enrichment: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  production: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
  evolution: 'bg-green-500/20 text-green-400 border-green-500/30',
};

export function ActivityFeed({ logs }: { logs: AgentLog[] }) {
  return (
    <div className="space-y-2 max-h-[600px] overflow-auto">
      {logs.map(log => (
        <div key={log.id} className="bg-dark border border-yellow-dim p-3 hover:bg-yellow/5 transition-all">
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-xs text-yellow font-bold uppercase">{getAgentDescriptor(log.agent_name).name}</span>
            {log.context_layer && (
              <span className={`font-mono text-[9px] px-1.5 py-0.5 border ${layerColors[log.context_layer] || 'bg-yellow/10 text-yellow border-yellow/20'}`}>
                {log.context_layer}
              </span>
            )}
            <span className="font-mono text-[10px] text-yellow-muted ml-auto">
              {new Date(log.created_at).toLocaleTimeString()}
            </span>
          </div>
          <p className="font-mono text-xs text-yellow-muted">{log.action}: {log.details?.slice(0, 200)}</p>
        </div>
      ))}
      {logs.length === 0 && (
        <p className="font-mono text-sm text-yellow-muted text-center py-8">No activity logs yet.</p>
      )}
    </div>
  );
}
