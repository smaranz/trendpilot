import { formatChatContext, GroupChatMessage } from '@/lib/agents/catalog';
import { getDb } from '@/lib/db';

// ---------------------------------------------------------------------------
// Module-level cache of the most recent chat snapshot.
//
// The active scan cycle publishes into this cache on every reset / message so
// the UI can stream the live room state while the agents are still running.
// After a cycle finishes, the final snapshot remains available for later reads.
// ---------------------------------------------------------------------------
let latestCycleChat: GroupChatMessage[] = [];

/** Snapshot the manager's messages so the chat API can serve them. */
export function setLastCycleChat(messages: GroupChatMessage[]): void {
  latestCycleChat = [...messages];
}

/** Read-only access for the chat API route. */
export function getLastCycleChat(): GroupChatMessage[] {
  return [...latestCycleChat];
}

function persistMessages(cycleId: number, messages: GroupChatMessage[]): void {
  const db = getDb();
  db.prepare('DELETE FROM group_chat_messages WHERE cycle_id = ?').run(cycleId);

  const insert = db.prepare(
    `INSERT INTO group_chat_messages (
      cycle_id, agent, role, content, model, signal_id, signal_title, video_url, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const insertMany = db.transaction((entries: GroupChatMessage[]) => {
    for (const message of entries) {
      insert.run(
        cycleId,
        message.agent,
        message.role,
        message.content,
        message.model ?? null,
        message.signalId ?? null,
        message.signalTitle ?? null,
        message.videoUrl ?? null,
        message.timestamp,
      );
    }
  });

  insertMany(messages);
}

export function getLatestStoredChat(): GroupChatMessage[] {
  const db = getDb();
  const latest = db.prepare('SELECT cycle_id FROM group_chat_messages ORDER BY cycle_id DESC, id DESC LIMIT 1').get() as
    | { cycle_id: number | null }
    | undefined;

  if (!latest?.cycle_id) {
    return getLastCycleChat();
  }

  const rows = db.prepare(
    `SELECT agent, role, content, timestamp, model, signal_id, signal_title, video_url
     FROM group_chat_messages
     WHERE cycle_id = ?
     ORDER BY id ASC`
  ).all(latest.cycle_id) as Array<{
    agent: string;
    role: string;
    content: string;
    timestamp: string;
    model: string | null;
    signal_id: string | null;
    signal_title: string | null;
    video_url: string | null;
  }>;

  return rows.map((row) => ({
    agent: row.agent,
    role: row.role,
    content: row.content,
    timestamp: row.timestamp,
    model: row.model,
    signalId: row.signal_id,
    signalTitle: row.signal_title,
    videoUrl: row.video_url,
  }));
}

/**
 * GroupChatManager encapsulates all inter-agent communication state.
 *
 * Each scan cycle creates its own instance so there is no shared global
 * mutable state between cycles or between concurrent requests.  Agents
 * receive the manager via their run-function parameters and use it as the
 * sole channel for reading / writing chat context.
 */
export class GroupChatManager {
  private messages: GroupChatMessage[] = [];
  private cycleId: number | null = null;

  constructor() {
    this.reset();
  }

  attachCycle(cycleId: number): void {
    this.cycleId = cycleId;
    persistMessages(cycleId, this.messages);
  }

  /** Clear history and inject the system boot message. */
  reset(): void {
    this.messages = [
      {
        agent: 'system',
        role: 'system',
        content:
          'New scan cycle started. Agents: collaborate to find, score, brief, and synthesize the strongest trend into a video-ready concept.',
        timestamp: new Date().toISOString(),
      },
    ];
    latestCycleChat = [...this.messages];
    if (this.cycleId !== null) {
      persistMessages(this.cycleId, this.messages);
    }
  }

  /** Append a message – the only way an agent may publish information. */
  addMessage(msg: Omit<GroupChatMessage, 'timestamp'>): void {
    this.messages.push({ ...msg, timestamp: new Date().toISOString() });
    latestCycleChat = [...this.messages];
    if (this.cycleId !== null) {
      persistMessages(this.cycleId, this.messages);
    }
  }

  /** Return a defensive copy of the full message history. */
  getMessages(): GroupChatMessage[] {
    return [...this.messages];
  }

  /**
   * Build a compact context string suitable for LLM injection.
   *
   * If a `signalId` is provided the context is scoped to messages that are
   * either global (no signalId) or belong to the given signal – useful for
   * the video-swarm agents that work on a single signal at a time.
   */
  buildContext(signalId?: string): string {
    const subset = signalId
      ? this.messages.filter((m) => !m.signalId || m.signalId === signalId)
      : this.messages;
    return formatChatContext(subset);
  }
}
