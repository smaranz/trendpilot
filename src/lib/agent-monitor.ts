import { AGENT_STATUS_ORDER, getAgentDescriptor } from '@/lib/agents/catalog';
import { getDb } from '@/lib/db';

export type AgentExecutionStatus = 'idle' | 'running' | 'completed' | 'error';
export type AgentBrowserMode = 'idle' | 'workspace' | 'page' | 'closed' | 'unavailable';
export type AgentTerminalState = 'idle' | 'running' | 'completed' | 'error' | 'unavailable';

export type AgentBrowserSnapshot = {
  available: boolean;
  mode: AgentBrowserMode;
  note: string | null;
  url: string | null;
  title: string | null;
  previewUrl: string | null;
  provider: 'openclaw' | null;
  profile: string | null;
  targetId: string | null;
  lastUpdated: string | null;
};

export type AgentTerminalSnapshot = {
  available: boolean;
  state: AgentTerminalState;
  command: string | null;
  cwd: string | null;
  note: string | null;
  output: string[];
  exitCode: number | null;
  lastUpdated: string | null;
};

export type AgentRuntimeSnapshot = {
  agentId: string;
  name: string;
  model: string;
  layer: string;
  icon: string;
  status: AgentExecutionStatus;
  currentAction: string | null;
  details: string | null;
  signalId: string | null;
  signalTitle: string | null;
  lastUpdated: string | null;
  browser: AgentBrowserSnapshot;
  terminal: AgentTerminalSnapshot;
};

type AgentRuntimePatch = Partial<Omit<AgentRuntimeSnapshot, 'agentId' | 'browser' | 'terminal' | 'name' | 'model' | 'layer' | 'icon'>>;
type AgentBrowserPatch = Partial<AgentBrowserSnapshot>;
type AgentTerminalPatch = Partial<AgentTerminalSnapshot>;

const statusOrder = new Map(AGENT_STATUS_ORDER.map((agent, index) => [agent.id, index]));

let runtimeState = new Map<string, AgentRuntimeSnapshot>();

function now() {
  return new Date().toISOString();
}

function createDefaultSnapshot(agentId: string): AgentRuntimeSnapshot {
  const descriptor = getAgentDescriptor(agentId);

  return {
    agentId,
    name: descriptor.name,
    model: descriptor.model,
    layer: descriptor.layer,
    icon: descriptor.icon,
    status: 'idle',
    currentAction: null,
    details: null,
    signalId: null,
    signalTitle: null,
    lastUpdated: null,
    browser: {
      available: false,
      mode: 'idle',
      note: null,
      url: null,
      title: null,
      previewUrl: null,
      provider: null,
      profile: null,
      targetId: null,
      lastUpdated: null,
    },
    terminal: {
      available: false,
      state: 'idle',
      command: null,
      cwd: null,
      note: null,
      output: [],
      exitCode: null,
      lastUpdated: null,
    },
  };
}

function ensureAgent(agentId: string): AgentRuntimeSnapshot {
  const existing = runtimeState.get(agentId);
  if (existing) {
    return existing;
  }

  const created = createDefaultSnapshot(agentId);
  runtimeState.set(agentId, created);
  return created;
}

function sortSnapshots(entries: AgentRuntimeSnapshot[]): AgentRuntimeSnapshot[] {
  return entries.sort((a, b) => {
    const aOrder = statusOrder.get(a.agentId) ?? Number.MAX_SAFE_INTEGER;
    const bOrder = statusOrder.get(b.agentId) ?? Number.MAX_SAFE_INTEGER;
    return aOrder - bOrder;
  });
}

function persistSnapshot(snapshot: AgentRuntimeSnapshot): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO agent_runtime_state (agent_id, payload, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(agent_id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`
  ).run(snapshot.agentId, JSON.stringify(snapshot));
}

export function resetAgentMonitor(agentIds: string[]): void {
  runtimeState = new Map(agentIds.map((agentId) => [agentId, createDefaultSnapshot(agentId)]));
  const db = getDb();
  db.prepare('DELETE FROM agent_runtime_state').run();
  for (const snapshot of Array.from(runtimeState.values())) {
    persistSnapshot(snapshot);
  }
}

export function updateAgentRuntime(agentId: string, patch: AgentRuntimePatch): void {
  const current = ensureAgent(agentId);
  const next = {
    ...current,
    ...patch,
    lastUpdated: now(),
  };
  runtimeState.set(agentId, next);
  persistSnapshot(next);
}

export function updateAgentBrowser(agentId: string, patch: AgentBrowserPatch): void {
  const current = ensureAgent(agentId);
  const next = {
    ...current,
    lastUpdated: now(),
    browser: {
      ...current.browser,
      ...patch,
      lastUpdated: now(),
    },
  };
  runtimeState.set(agentId, next);
  persistSnapshot(next);
}

export function updateAgentTerminal(agentId: string, patch: AgentTerminalPatch): void {
  const current = ensureAgent(agentId);
  const next = {
    ...current,
    lastUpdated: now(),
    terminal: {
      ...current.terminal,
      ...patch,
      lastUpdated: now(),
    },
  };
  runtimeState.set(agentId, next);
  persistSnapshot(next);
}

export function setAgentRunning(
  agentId: string,
  currentAction: string,
  details?: string,
  extras?: Pick<AgentRuntimeSnapshot, 'signalId' | 'signalTitle'>
): void {
  updateAgentRuntime(agentId, {
    status: 'running',
    currentAction,
    details: details ?? null,
    signalId: extras?.signalId ?? null,
    signalTitle: extras?.signalTitle ?? null,
  });
}

export function setAgentCompleted(
  agentId: string,
  details?: string,
  extras?: Pick<AgentRuntimeSnapshot, 'signalId' | 'signalTitle'>
): void {
  updateAgentRuntime(agentId, {
    status: 'completed',
    currentAction: 'Complete',
    details: details ?? null,
    signalId: extras?.signalId ?? null,
    signalTitle: extras?.signalTitle ?? null,
  });
}

export function setAgentError(
  agentId: string,
  details: string,
  extras?: Pick<AgentRuntimeSnapshot, 'signalId' | 'signalTitle'>
): void {
  updateAgentRuntime(agentId, {
    status: 'error',
    currentAction: 'Error',
    details,
    signalId: extras?.signalId ?? null,
    signalTitle: extras?.signalTitle ?? null,
  });
}

export function getAgentMonitorSnapshot(): AgentRuntimeSnapshot[] {
  if (runtimeState.size > 0) {
    return sortSnapshots(Array.from(runtimeState.values()));
  }

  const db = getDb();
  const rows = db.prepare('SELECT payload FROM agent_runtime_state').all() as Array<{ payload: string }>;
  const parsed = rows
    .map((row) => {
      try {
        return JSON.parse(row.payload) as AgentRuntimeSnapshot;
      } catch {
        return null;
      }
    })
    .filter((entry): entry is AgentRuntimeSnapshot => entry !== null);

  return sortSnapshots(parsed);
}
