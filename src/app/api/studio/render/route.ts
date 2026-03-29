import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb, Signal } from '@/lib/db';
import { GroupChatManager, setLastCycleChat } from '@/lib/group-chat-manager';
import { BrowserSessionManager } from '@/lib/browser-session-manager';
import { TerminalSessionManager } from '@/lib/agent-terminal-manager';
import { AGENT_STATUS_ORDER } from '@/lib/agents/catalog';
import { resetAgentMonitor, setAgentError } from '@/lib/agent-monitor';
import { runSelectedSignalVideo } from '@/lib/agents/video-swarm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const signalId = typeof body?.signalId === 'string' ? body.signalId : null;

  if (!signalId) {
    return NextResponse.json({ error: 'signalId is required.' }, { status: 400 });
  }

  const db = getDb();
  const sourceSignal = db.prepare('SELECT * FROM signals WHERE id = ?').get(signalId) as Signal | undefined;
  if (!sourceSignal) {
    return NextResponse.json({ error: 'Signal not found.' }, { status: 404 });
  }
  if (!sourceSignal.content_brief) {
    return NextResponse.json({ error: 'This signal is not briefed yet, so it cannot be rendered.' }, { status: 400 });
  }

  const chatManager = new GroupChatManager();
  const browserManager = new BrowserSessionManager();
  const terminalManager = new TerminalSessionManager();
  const monitoredAgents = AGENT_STATUS_ORDER.map((agent) => agent.id);
  resetAgentMonitor(monitoredAgents);

  let cycleId: number | null = null;

  try {
    const cycleResult = db.prepare('INSERT INTO cycles (status) VALUES (?)').run('running');
    cycleId = cycleResult.lastInsertRowid as number;
    chatManager.attachCycle(cycleId);

    db.prepare(
      'INSERT INTO agent_logs (id, agent_name, action, context_layer, details, cycle_id) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      crypto.randomUUID(),
      'system',
      'phase_start',
      'production',
      `Manual Studio render requested for "${sourceSignal.title}".`,
      cycleId,
    );

    chatManager.addMessage({
      agent: 'system',
      role: 'system',
      content: `Manual Studio render requested for "${sourceSignal.title}". The five-agent Claude Opus 4.6 via Auggie production room is working on the selected signal now.`,
      signalId: sourceSignal.id,
      signalTitle: sourceSignal.title,
    });

    const sessionEntries = await Promise.all(
      monitoredAgents.map(async (agentId) => [agentId, await browserManager.getSession(agentId)] as const)
    );
    const sessions = Object.fromEntries(sessionEntries);
    const terminalEntries = await Promise.all(
      monitoredAgents.map(async (agentId) => [agentId, await terminalManager.getSession(agentId)] as const)
    );
    const terminalSessions = Object.fromEntries(terminalEntries);

    const success = await runSelectedSignalVideo(
      cycleId,
      signalId,
      chatManager,
      {
        video_trend_hunter: sessions.video_trend_hunter,
        video_audience_editor: sessions.video_audience_editor,
        video_visual_director: sessions.video_visual_director,
        video_platform_producer: sessions.video_platform_producer,
        video_quality_skeptic: sessions.video_quality_skeptic,
      },
      {
        video_trend_hunter: terminalSessions.video_trend_hunter,
        video_audience_editor: terminalSessions.video_audience_editor,
        video_visual_director: terminalSessions.video_visual_director,
        video_platform_producer: terminalSessions.video_platform_producer,
        video_quality_skeptic: terminalSessions.video_quality_skeptic,
      },
    );

    db.prepare("UPDATE cycles SET status = ?, completed_at = datetime('now') WHERE id = ?")
      .run(success ? 'completed' : 'failed', cycleId);

    const signal = db.prepare('SELECT * FROM signals WHERE id = ?').get(signalId) as Signal | undefined;
    const chat = chatManager.getMessages();
    setLastCycleChat(chat);

    return NextResponse.json({
      ok: success,
      cycleId,
      signal,
      chat,
    });
  } catch (error) {
    console.error('Studio render error:', error);
    const message = error instanceof Error ? error.message : String(error);
    for (const agentId of monitoredAgents) {
      setAgentError(agentId, 'Studio render aborted before the agent completed its work.');
    }

    if (cycleId !== null) {
      db.prepare("UPDATE cycles SET status = ?, completed_at = datetime('now') WHERE id = ?")
        .run('failed', cycleId);
      db.prepare(
        'INSERT INTO agent_logs (id, agent_name, action, context_layer, details, cycle_id) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(crypto.randomUUID(), 'system', 'manual_render_failed', 'production', message, cycleId);
    }

    return NextResponse.json(
      { error: 'Selected signal render failed.', details: message },
      { status: 500 },
    );
  } finally {
    await browserManager.closeAll();
    await terminalManager.closeAll();
  }
}
