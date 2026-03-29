'use client';

import { useEffect, useMemo, useState } from 'react';
import { ActivityFeed } from '@/components/agents/ActivityFeed';
import { AgentBrowserPanel } from '@/components/agents/AgentBrowserPanel';
import { AgentStatusCard } from '@/components/agents/AgentStatusCard';
import { AgentTerminalPanel } from '@/components/agents/AgentTerminalPanel';
import { GroupChat } from '@/components/agents/GroupChat';
import { AGENT_STATUS_ORDER, GroupChatMessage } from '@/lib/agents/catalog';
import type { AgentRuntimeSnapshot } from '@/lib/agent-monitor';

type AgentLog = { id: string; agent_name: string; action: string; context_layer: string | null; details: string | null; cycle_id: number | null; created_at: string };

export default function AgentsPage() {
  const [logs, setLogs] = useState<AgentLog[]>([]);
  const [chat, setChat] = useState<GroupChatMessage[]>([]);
  const [runtime, setRuntime] = useState<AgentRuntimeSnapshot[]>([]);
  const [tab, setTab] = useState<'activity' | 'chat'>('chat');
  const [filter, setFilter] = useState('all');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    const load = async () => {
      const [logsRes, chatRes, runtimeRes] = await Promise.all([
        fetch('/api/logs', { cache: 'no-store' }),
        fetch('/api/chat', { cache: 'no-store' }),
        fetch('/api/agents/runtime', { cache: 'no-store' }),
      ]);

      if (!isMounted) {
        return;
      }

      setLogs(await logsRes.json());
      setChat(await chatRes.json());
      setRuntime(await runtimeRes.json());
    };

    load().catch(console.error);
    const intervalId = window.setInterval(() => {
      load().catch(console.error);
    }, 2000);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const coreAgents = AGENT_STATUS_ORDER.filter((agent) => agent.layer !== 'production');
  const productionAgents = AGENT_STATUS_ORDER.filter((agent) => agent.layer === 'production');
  const runtimeById = useMemo(
    () => new Map(runtime.map((entry) => [entry.agentId, entry])),
    [runtime]
  );

  useEffect(() => {
    if (selectedAgentId && runtimeById.has(selectedAgentId)) {
      return;
    }

    const firstRunning = runtime.find((entry) => entry.status === 'running');
    setSelectedAgentId(firstRunning?.agentId || AGENT_STATUS_ORDER[0]?.id || null);
  }, [runtime, runtimeById, selectedAgentId]);

  const selectedAgent = selectedAgentId ? runtimeById.get(selectedAgentId) || null : null;

  return (
    <div className="flex flex-col gap-6 h-full">
      <h2 className="font-mono text-2xl font-bold text-yellow">AGENT ACTIVITY</h2>

      {/* Tabs */}
      <div className="flex gap-2">
        <button
          onClick={() => setTab('activity')}
          className={`font-mono text-xs px-4 py-2 border transition-all ${
            tab === 'activity' ? 'bg-yellow text-black border-yellow font-bold' : 'border-yellow-dim text-yellow-muted hover:text-yellow'
          }`}
        >
          ACTIVITY LOG
        </button>
        <button
          onClick={() => setTab('chat')}
          className={`font-mono text-xs px-4 py-2 border transition-all ${
            tab === 'chat' ? 'bg-yellow text-black border-yellow font-bold' : 'border-yellow-dim text-yellow-muted hover:text-yellow'
          }`}
        >
          AGENT GROUP CHAT
        </button>
      </div>

      {tab === 'activity' ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
          <div className="min-w-0">
            <div className="flex gap-2 mb-4">
              {['all', 'selection', 'enrichment', 'production', 'evolution'].map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`font-mono text-[10px] px-2 py-1 border uppercase ${
                    filter === f ? 'bg-yellow text-black border-yellow' : 'border-yellow-dim text-yellow-muted'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <ActivityFeed logs={filter === 'all' ? logs : logs.filter(l => l.context_layer === filter)} />
          </div>

          <div className="space-y-5">
            <div>
              <p className="font-mono text-[10px] text-yellow-muted uppercase mb-3">Core Pipeline</p>
              <div className="space-y-3">
                {coreAgents.map((agent) => (
                  <AgentStatusCard
                    key={agent.id}
                    name={agent.name}
                    model={agent.model}
                    layer={agent.layer}
                    icon={agent.icon}
                    logCount={logs.filter((log) => log.agent_name === agent.id).length}
                    status={runtimeById.get(agent.id)?.status}
                    currentAction={runtimeById.get(agent.id)?.currentAction}
                    details={runtimeById.get(agent.id)?.details}
                    signalTitle={runtimeById.get(agent.id)?.signalTitle}
                    browserMode={runtimeById.get(agent.id)?.browser.mode}
                    browserTitle={runtimeById.get(agent.id)?.browser.title}
                    terminalState={runtimeById.get(agent.id)?.terminal.state}
                    isSelected={selectedAgentId === agent.id}
                    onSelect={() => setSelectedAgentId(agent.id)}
                  />
                ))}
              </div>
            </div>

            <div>
              <p className="font-mono text-[10px] text-yellow-muted uppercase mb-3">Five-Agent Video Swarm</p>
              <div className="space-y-3">
                {productionAgents.map((agent) => (
                  <AgentStatusCard
                    key={agent.id}
                    name={agent.name}
                    model={agent.model}
                    layer={agent.layer}
                    icon={agent.icon}
                    logCount={logs.filter((log) => log.agent_name === agent.id).length}
                    status={runtimeById.get(agent.id)?.status}
                    currentAction={runtimeById.get(agent.id)?.currentAction}
                    details={runtimeById.get(agent.id)?.details}
                    signalTitle={runtimeById.get(agent.id)?.signalTitle}
                    browserMode={runtimeById.get(agent.id)?.browser.mode}
                    browserTitle={runtimeById.get(agent.id)?.browser.title}
                    terminalState={runtimeById.get(agent.id)?.terminal.state}
                    isSelected={selectedAgentId === agent.id}
                    onSelect={() => setSelectedAgentId(agent.id)}
                  />
                ))}
              </div>
            </div>

            <div>
              <p className="font-mono text-[10px] text-yellow-muted uppercase mb-3">Browser Monitor</p>
              <AgentBrowserPanel agent={selectedAgent} />
            </div>

            <div>
              <p className="font-mono text-[10px] text-yellow-muted uppercase mb-3">Terminal Monitor</p>
              <AgentTerminalPanel agent={selectedAgent} />
            </div>
          </div>
        </div>
      ) : (
        <GroupChat messages={chat} />
      )}
    </div>
  );
}
