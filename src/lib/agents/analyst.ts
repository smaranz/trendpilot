import { getDb, AgentConfig, Signal } from '@/lib/db';
import { callGPT54 } from '@/lib/llm';
import { GroupChatManager } from '@/lib/group-chat-manager';
import { AgentBrowserSession } from '@/lib/browser-session-manager';
import { setAgentCompleted, setAgentError, setAgentRunning } from '@/lib/agent-monitor';
import crypto from 'crypto';

function log(cycleId: number, action: string, details: string) {
  const db = getDb();
  db.prepare(
    'INSERT INTO agent_logs (id, agent_name, action, context_layer, details, cycle_id) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), 'analyst', action, 'enrichment', details, cycleId);
}

export async function runAnalyst(
  cycleId: number,
  chatManager: GroupChatManager,
  browserSession: AgentBrowserSession,
): Promise<number> {
  const db = getDb();
  const config = db.prepare('SELECT * FROM agent_config WHERE id = 1').get() as AgentConfig;
  const sourceWeights = JSON.parse(config.source_weights) as Record<string, number>;
  const keywords = JSON.parse(config.niche_keywords) as string[];
  const rules = JSON.parse(config.context_rules) as string[];

  try {
    setAgentRunning(
      'analyst',
      'Loading scoring context',
      'Preparing memory, source weights, and scoring rules for the current cycle.'
    );

    const recentCycles = db.prepare(
      'SELECT id FROM cycles WHERE status = ? ORDER BY id DESC LIMIT 3'
    ).all('completed') as { id: number }[];
    const cycleIds = recentCycles.map(c => c.id);

    let memoryStr = 'No prior cycle data yet.';
    if (cycleIds.length > 0) {
      const placeholders = cycleIds.map(() => '?').join(',');
      const feedbackSignals = db.prepare(
        `SELECT source, feedback FROM signals WHERE cycle_id IN (${placeholders}) AND feedback IS NOT NULL`
      ).all(...cycleIds) as { source: string; feedback: string }[];

      const sourceStats: Record<string, { useful: number; total: number }> = {};
      for (const s of feedbackSignals) {
        if (!sourceStats[s.source]) sourceStats[s.source] = { useful: 0, total: 0 };
        sourceStats[s.source].total++;
        if (s.feedback === 'useful') sourceStats[s.source].useful++;
      }
      const parts = Object.entries(sourceStats).map(([src, st]) =>
        `${src}: ${Math.round((st.useful / st.total) * 100)}%`
      );
      if (parts.length > 0) memoryStr = `Hit rates: ${parts.join(', ')}`;
    }

    const signals = db.prepare(
      'SELECT * FROM signals WHERE cycle_id = ? AND status = ?'
    ).all(cycleId, 'pending') as Signal[];

    await browserSession.showWorkspace({
      title: 'Scoring pending signals',
      subtitle: `Applying niche-fit and virality scoring to ${signals.length} pending candidates.`,
      lines: [
        `Creator niche: ${config.niche}`,
        `Keywords in play: ${keywords.slice(0, 4).join(', ') || 'none'}`,
        memoryStr,
      ],
    });

    let passed = 0;
    const topSignals: { title: string; rel: number; vir: number }[] = [];

    for (let index = 0; index < signals.length; index++) {
      const signal = signals[index];
      setAgentRunning(
        'analyst',
        `Scoring signal ${index + 1} of ${signals.length}`,
        signal.title,
        { signalId: signal.id, signalTitle: signal.title }
      );

      if (index === 0 || (index + 1) % 4 === 0) {
        await browserSession.showWorkspace({
          title: `Scoring signal ${index + 1} of ${signals.length}`,
          subtitle: signal.title,
          lines: [
            `Source: ${signal.source}`,
            `Raw engagement score: ${signal.raw_score}`,
            `Threshold: ${config.relevance_threshold}`,
            memoryStr,
          ],
        });
      }

      const systemPrompt = `You are a trend analyst for a content creator.
CREATOR NICHE: ${config.niche}
KEYWORDS: ${keywords.join(', ')}
SOURCE TRUST: Reddit=${sourceWeights.reddit || 0.8}, HackerNews=${sourceWeights.hackernews || 0.7}, GoogleTrends=${sourceWeights.google_trends || 0.9}
RULES: ${rules.length > 0 ? rules.join('; ') : 'None yet'}
MEMORY: ${memoryStr}

Score this signal. JSON only: {"relevance_score": 0-100, "virality_score": 0-100}`;

      const userPrompt = `Score: "${signal.title}" from ${signal.source} (engagement: ${signal.raw_score})`;

      const contextSnapshot = JSON.stringify({
        niche: config.niche,
        keywords,
        sourceWeights,
        rules,
        memory: memoryStr,
        threshold: config.relevance_threshold,
      });

      try {
        const result = await callGPT54(chatManager, systemPrompt, userPrompt);
        const parsed = JSON.parse(result);
        const rel = parsed.relevance_score ?? 50;
        const vir = parsed.virality_score ?? 50;
        const status = rel >= config.relevance_threshold ? 'scored' : 'dismissed';

        db.prepare(
          'UPDATE signals SET relevance_score = ?, virality_score = ?, status = ?, context_snapshot = ? WHERE id = ?'
        ).run(rel, vir, status, contextSnapshot, signal.id);

        if (status === 'scored') {
          passed++;
          topSignals.push({ title: signal.title, rel, vir });
        }

        log(cycleId, `scored_${status}`, `"${signal.title}" → rel=${rel}, vir=${vir}, ${status}`);
      } catch (e) {
        console.error('Analyst error for signal:', signal.title, e);
        db.prepare('UPDATE signals SET status = ? WHERE id = ?').run('error', signal.id);
      }
    }

    db.prepare('UPDATE cycles SET signals_passed = ? WHERE id = ?').run(passed, cycleId);

    const top3 = topSignals.sort((a, b) => b.rel - a.rel).slice(0, 3)
      .map(s => `"${s.title}" (rel=${s.rel})`).join(', ');

    const msg = `Scored ${signals.length} signals. ${passed} passed threshold (${config.relevance_threshold}). Top: ${top3 || 'none'}. Dismissed ${signals.length - passed} signals.`;

    await browserSession.showWorkspace({
      title: 'Scoring complete',
      subtitle: `${passed} signals passed the current threshold of ${config.relevance_threshold}.`,
      lines: [
        `Top ranked signals: ${top3 || 'none'}`,
        `Dismissed: ${signals.length - passed}`,
        memoryStr,
      ],
    });

    chatManager.addMessage({ agent: 'analyst', role: 'analyst', model: 'GPT-5.4', content: msg });
    log(cycleId, 'scoring_complete', msg);
    setAgentCompleted('analyst', msg);

    return passed;
  } catch (error) {
    const details = error instanceof Error ? error.message : String(error);
    setAgentError('analyst', details);
    await browserSession.showWorkspace({
      title: 'Analyst encountered an error',
      subtitle: details,
      lines: ['Signal scoring stopped before the pass/fail sweep finished.'],
    });
    throw error;
  }
}
