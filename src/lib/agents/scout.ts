import { getDb, AgentConfig } from '@/lib/db';
import { GroupChatManager } from '@/lib/group-chat-manager';
import { AgentBrowserSession } from '@/lib/browser-session-manager';
import { setAgentCompleted, setAgentError, setAgentRunning } from '@/lib/agent-monitor';
import { fetchReddit, RawSignal } from '@/lib/sources/reddit';
import crypto from 'crypto';

function log(cycleId: number, action: string, details: string) {
  const db = getDb();
  db.prepare(
    'INSERT INTO agent_logs (id, agent_name, action, context_layer, details, cycle_id) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), 'scout', action, 'selection', details, cycleId);
}

export async function runScout(
  cycleId: number,
  chatManager: GroupChatManager,
  browserSession: AgentBrowserSession,
): Promise<number> {
  const db = getDb();
  const config = db.prepare('SELECT * FROM agent_config WHERE id = 1').get() as AgentConfig;
  const sourceWeights = JSON.parse(config.source_weights) as Record<string, number>;

  try {
    setAgentRunning(
      'scout',
      'Scanning source feeds',
      'Collecting Reddit candidates.'
    );
    await browserSession.showWorkspace({
      title: 'Scanning trend sources',
      subtitle: 'Collecting candidate signals from Reddit.',
      lines: [
        'Reddit: scanning high-signal communities.',
      ],
    });

    const reddit = await fetchReddit();

    const allSignals: RawSignal[] = [...reddit];
    const totalFound = allSignals.length;

    setAgentRunning(
      'scout',
      'Filtering raw candidates',
      `Reviewing ${totalFound} signals against source weight and quality thresholds.`
    );

    const seen = new Set<string>();
    const filtered = allSignals.filter(s => {
      if (s.raw_score < 10) return false;
      if (s.title.length < 20) return false;
      const key = s.title.toLowerCase().trim();
      if (seen.has(key)) return false;
      seen.add(key);
      if (sourceWeights[s.source] !== undefined && sourceWeights[s.source] < 0.3) return false;
      return true;
    });

    const insert = db.prepare(
      'INSERT INTO signals (id, title, source, url, raw_score, status, cycle_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const s of filtered) {
      insert.run(crypto.randomUUID(), s.title, s.source, s.url, s.raw_score, 'pending', cycleId);
    }

    db.prepare('UPDATE cycles SET signals_found = ?, signals_pre_filtered = ? WHERE id = ?')
      .run(totalFound, filtered.length, cycleId);

    const topSignal = [...filtered].sort((a, b) => b.raw_score - a.raw_score)[0];
    const redditCount = reddit.length;

    if (topSignal?.url) {
      await browserSession.navigate(topSignal.url, `Previewing top candidate: ${topSignal.title}`);
    } else {
      await browserSession.showWorkspace({
        title: 'Top candidate selected',
        subtitle: topSignal?.title || 'No strong candidate surfaced this cycle.',
        lines: [
          `Signals found: ${totalFound}`,
          `Shortlisted: ${filtered.length}`,
          `Top source: ${topSignal?.source || 'n/a'}`,
          `Top raw score: ${topSignal?.raw_score || 0}`,
        ],
      });
    }

    const msg = `Found ${totalFound} signals (${redditCount} Reddit). Pre-filtered to ${filtered.length}. Top signal: "${topSignal?.title || 'none'}" (score: ${topSignal?.raw_score || 0}).`;

    chatManager.addMessage({ agent: 'scout', role: 'scout', model: 'GPT-5.4', content: msg });
    log(cycleId, 'scan_complete', msg);
    setAgentCompleted('scout', msg);

    return filtered.length;
  } catch (error) {
    const details = error instanceof Error ? error.message : String(error);
    setAgentError('scout', details);
    await browserSession.showWorkspace({
      title: 'Scout encountered an error',
      subtitle: details,
      lines: ['The scan could not complete. Check server logs for more detail.'],
    });
    throw error;
  }
}
