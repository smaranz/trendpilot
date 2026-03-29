import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { GroupChatManager, setLastCycleChat } from '@/lib/group-chat-manager';
import { TerminalSessionManager } from '@/lib/agent-terminal-manager';
import { BrowserSessionManager } from '@/lib/browser-session-manager';
import { resetAgentMonitor, setAgentError } from '@/lib/agent-monitor';
import { runScout } from '@/lib/agents/scout';
import { runAnalyst } from '@/lib/agents/analyst';
import { runStrategist } from '@/lib/agents/strategist';
import { runLearner } from '@/lib/agents/learner';
import { runVideoSwarm } from '@/lib/agents/video-swarm';
import crypto from 'crypto';
import { AGENT_STATUS_ORDER } from '@/lib/agents/catalog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Each POST to /api/scan creates its own GroupChatManager and
 * BrowserSessionManager instances. All inter-agent communication flows
 * exclusively through the chatManager; each agent receives its own
 * isolated OpenClaw-backed browser session plus a dedicated terminal session.
 */
export async function POST(req: NextRequest) {
  const requestBody = await req.json().catch(() => null);
  const autoRenderTop = requestBody?.autoRenderTop === true;
  const chatManager = new GroupChatManager();
  const browserManager = new BrowserSessionManager();
  const terminalManager = new TerminalSessionManager();
  const monitoredAgents = AGENT_STATUS_ORDER.map((agent) => agent.id);
  resetAgentMonitor(monitoredAgents);

  try {
    const db = getDb();

    // Create new cycle
    const result = db.prepare(
      'INSERT INTO cycles (status) VALUES (?)'
    ).run('running');
    const cycleId = result.lastInsertRowid as number;
    chatManager.attachCycle(cycleId);

    // Provision isolated browser sessions for each visible agent card.
    const sessionEntries = await Promise.all(
      monitoredAgents.map(async (agentId) => [agentId, await browserManager.getSession(agentId)] as const)
    );
    const sessions = Object.fromEntries(sessionEntries);
    const terminalEntries = await Promise.all(
      monitoredAgents.map(async (agentId) => [agentId, await terminalManager.getSession(agentId)] as const)
    );
    const terminalSessions = Object.fromEntries(terminalEntries);

    const scoutSession = sessions.scout;
    const analystSession = sessions.analyst;
    const strategistSession = sessions.strategist;
    const learnerSession = sessions.learner;

    // Phase 1: Scout (Context Selection)
    db.prepare('INSERT INTO agent_logs (id, agent_name, action, context_layer, details, cycle_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), 'system', 'phase_start', 'selection', 'Phase 1: Scout starting...', cycleId);
    await runScout(cycleId, chatManager, scoutSession);

    // Phase 2: Analyst (Context Enrichment)
    db.prepare('INSERT INTO agent_logs (id, agent_name, action, context_layer, details, cycle_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), 'system', 'phase_start', 'enrichment', 'Phase 2: Analyst starting...', cycleId);
    await runAnalyst(cycleId, chatManager, analystSession);

    // Phase 3: Strategist (Brief Generation)
    db.prepare('INSERT INTO agent_logs (id, agent_name, action, context_layer, details, cycle_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), 'system', 'phase_start', 'enrichment', 'Phase 3: Strategist starting...', cycleId);
    await runStrategist(cycleId, chatManager, strategistSession);

    if (autoRenderTop) {
      db.prepare('INSERT INTO agent_logs (id, agent_name, action, context_layer, details, cycle_id) VALUES (?, ?, ?, ?, ?, ?)')
        .run(crypto.randomUUID(), 'system', 'phase_start', 'production', 'Phase 3.5: Five-agent Claude video swarm starting...', cycleId);
      const videosGenerated = await runVideoSwarm(cycleId, chatManager, {
        video_trend_hunter: sessions.video_trend_hunter,
        video_audience_editor: sessions.video_audience_editor,
        video_visual_director: sessions.video_visual_director,
        video_platform_producer: sessions.video_platform_producer,
        video_quality_skeptic: sessions.video_quality_skeptic,
      }, {
        video_trend_hunter: terminalSessions.video_trend_hunter,
        video_audience_editor: terminalSessions.video_audience_editor,
        video_visual_director: terminalSessions.video_visual_director,
        video_platform_producer: terminalSessions.video_platform_producer,
        video_quality_skeptic: terminalSessions.video_quality_skeptic,
      });
      chatManager.addMessage({
        agent: 'system',
        role: 'system',
        content: `Collaborative video stage complete. ${videosGenerated} narrated explainer short${videosGenerated === 1 ? '' : 's'} rendered from five-agent Claude Opus 4.6 via Auggie research on the strongest briefed signal.`,
      });
    } else {
      chatManager.addMessage({
        agent: 'system',
        role: 'system',
        content: 'Strategist briefs are ready. Choose the exact signal you want in Video Studio to launch the five-agent Claude Opus 4.6 plus Remotion production flow.',
      });
    }

    // Phase 4: Learner (Memory + Evolution)
    db.prepare('INSERT INTO agent_logs (id, agent_name, action, context_layer, details, cycle_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), 'system', 'phase_start', 'evolution', 'Phase 4: Learner starting...', cycleId);
    await runLearner(cycleId, chatManager, learnerSession);

    // Complete cycle
    db.prepare("UPDATE cycles SET status = ?, completed_at = datetime('now') WHERE id = ?")
      .run('completed', cycleId);

    const cycle = db.prepare('SELECT * FROM cycles WHERE id = ?').get(cycleId);
    const signals = db.prepare('SELECT * FROM signals WHERE cycle_id = ?').all(cycleId);
    const chat = chatManager.getMessages();
    setLastCycleChat(chat);

    return NextResponse.json({ cycle, signals, chat });
  } catch (error) {
    console.error('Scan error:', error);
    for (const agentId of monitoredAgents) {
      setAgentError(agentId, 'Scan aborted before the agent completed its work.');
    }
    return NextResponse.json(
      { error: 'Scan cycle failed', details: String(error) },
      { status: 500 }
    );
  } finally {
    // Always clean up browser sessions, even on error
    await browserManager.closeAll();
    await terminalManager.closeAll();
  }
}
