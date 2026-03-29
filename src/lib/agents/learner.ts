import { getDb, AgentConfig } from '@/lib/db';
import { callClaudeOpus } from '@/lib/llm';
import { GroupChatManager } from '@/lib/group-chat-manager';
import { AgentBrowserSession } from '@/lib/browser-session-manager';
import { setAgentCompleted, setAgentError, setAgentRunning } from '@/lib/agent-monitor';
import crypto from 'crypto';

function log(cycleId: number, action: string, details: string) {
  const db = getDb();
  db.prepare(
    'INSERT INTO agent_logs (id, agent_name, action, context_layer, details, cycle_id) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), 'learner', action, 'evolution', details, cycleId);
}

function logEvolution(cycleId: number, changeType: string, oldVal: string, newVal: string, reason: string) {
  const db = getDb();
  db.prepare(
    'INSERT INTO context_evolution_log (id, cycle_id, change_type, old_value, new_value, reason) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), cycleId, changeType, oldVal, newVal, reason);
}

export async function runLearner(
  cycleId: number,
  chatManager: GroupChatManager,
  browserSession: AgentBrowserSession,
): Promise<void> {
  const db = getDb();
  const config = db.prepare('SELECT * FROM agent_config WHERE id = 1').get() as AgentConfig;
  const sourceWeights = JSON.parse(config.source_weights) as Record<string, number>;
  const rules = JSON.parse(config.context_rules) as string[];

  try {
    setAgentRunning(
      'learner',
      'Reviewing feedback memory',
      'Computing hit rates and updating the system configuration for the next cycle.'
    );

    const recentCycles = db.prepare(
      'SELECT id FROM cycles WHERE status = ? ORDER BY id DESC LIMIT 5'
    ).all('completed') as { id: number }[];
    const cycleIds = [...recentCycles.map(c => c.id), cycleId];
    const placeholders = cycleIds.map(() => '?').join(',');

    const feedbackSignals = db.prepare(
      `SELECT title, source, feedback FROM signals WHERE cycle_id IN (${placeholders}) AND feedback IS NOT NULL`
    ).all(...cycleIds) as { title: string; source: string; feedback: string }[];

    const useful = feedbackSignals.filter(s => s.feedback === 'useful');
    const notUseful = feedbackSignals.filter(s => s.feedback === 'not_useful');
    const total = feedbackSignals.length;
    const hitRate = total > 0 ? useful.length / total : 0;

    const sourceStats: Record<string, { useful: number; total: number }> = {};
    for (const s of feedbackSignals) {
      if (!sourceStats[s.source]) sourceStats[s.source] = { useful: 0, total: 0 };
      sourceStats[s.source].total++;
      if (s.feedback === 'useful') sourceStats[s.source].useful++;
    }

    const memoryMsg = `Memory review: Overall hit rate=${Math.round(hitRate * 100)}%. ${Object.entries(sourceStats).map(([src, st]) => `${src}=${Math.round((st.useful / st.total) * 100)}%`).join(', ')}. ${useful.length} useful, ${notUseful.length} not useful out of ${total} rated.`;

    await browserSession.showWorkspace({
      title: 'Reviewing cycle feedback',
      subtitle: `Overall hit rate is ${Math.round(hitRate * 100)}% across ${total} rated signals.`,
      lines: [
        memoryMsg,
        `Current threshold: ${config.relevance_threshold}`,
        `Existing rules: ${rules.length}`,
      ],
    });

    chatManager.addMessage({ agent: 'learner', role: 'learner', model: 'Claude Opus 4.6', content: memoryMsg });
    log(cycleId, 'memory_review', memoryMsg);

    const changes: string[] = [];

    if (total >= 3) {
      const oldThreshold = config.relevance_threshold;
      let newThreshold = oldThreshold;
      if (hitRate < 0.6) {
        newThreshold = Math.min(oldThreshold + 5, 95);
      } else if (hitRate > 0.85) {
        newThreshold = Math.max(oldThreshold - 3, 20);
      }
      if (newThreshold !== oldThreshold) {
        db.prepare("UPDATE agent_config SET relevance_threshold = ?, updated_at = datetime('now'), updated_by = ? WHERE id = 1")
          .run(newThreshold, 'learner');
        logEvolution(cycleId, 'threshold', String(oldThreshold), String(newThreshold),
          `Hit rate ${Math.round(hitRate * 100)}% → ${hitRate < 0.6 ? 'raising' : 'lowering'} threshold`);
        changes.push(`threshold ${oldThreshold}→${newThreshold}`);
      }
    }

    for (const [src, stats] of Object.entries(sourceStats)) {
      if (stats.total >= 2) {
        const srcRate = stats.useful / stats.total;
        const oldWeight = sourceWeights[src] ?? 0.5;
        let newWeight = oldWeight;
        if (srcRate > hitRate) newWeight = Math.min(oldWeight + 0.05, 1.0);
        else if (srcRate < hitRate) newWeight = Math.max(oldWeight - 0.05, 0.1);
        newWeight = Math.round(newWeight * 100) / 100;
        if (newWeight !== oldWeight) {
          sourceWeights[src] = newWeight;
          logEvolution(cycleId, 'source_weight', `${src}:${oldWeight}`, `${src}:${newWeight}`,
            `Source hit rate ${Math.round(srcRate * 100)}% vs overall ${Math.round(hitRate * 100)}%`);
          changes.push(`${src} weight ${oldWeight}→${newWeight}`);
        }
      }
    }
    db.prepare("UPDATE agent_config SET source_weights = ?, updated_at = datetime('now') WHERE id = 1")
      .run(JSON.stringify(sourceWeights));

    try {
      const rulePrompt = `You manage context rules for a trend-scoring AI system.
Current rules: ${JSON.stringify(rules)}

Recent feedback:
USEFUL: ${useful.map(s => `"${s.title}" (${s.source})`).join(', ') || 'none'}
NOT USEFUL: ${notUseful.map(s => `"${s.title}" (${s.source})`).join(', ') || 'none'}

Propose exactly ONE new rule, modification, or scoring critique.
JSON only: {"action": "add", "rule": "...", "reason": "..."}`;

      const result = await callClaudeOpus(chatManager, rulePrompt, 'Generate one learning rule based on feedback patterns.');
      const jsonMatch = result.match(/\{[\s\S]*?\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.rule) {
          rules.push(parsed.rule);
          db.prepare("UPDATE agent_config SET context_rules = ?, updated_at = datetime('now') WHERE id = 1")
            .run(JSON.stringify(rules));
          logEvolution(cycleId, 'rule_added', '[]', parsed.rule, parsed.reason || 'Learner rule');
          changes.push(`New rule: "${parsed.rule}"`);
        }
      }
    } catch (e) {
      console.error('Learner rule generation error:', e);
    }

    db.prepare('UPDATE cycles SET hit_rate = ? WHERE id = ?').run(hitRate, cycleId);

    const finalMsg = `Learning complete. ${changes.length > 0 ? changes.join('. ') : 'No changes needed this cycle.'}`;
    await browserSession.showWorkspace({
      title: 'Learning complete',
      subtitle: finalMsg,
      lines: changes.length > 0 ? changes : ['No configuration changes were necessary this cycle.'],
    });
    chatManager.addMessage({ agent: 'learner', role: 'learner', model: 'Claude Opus 4.6', content: finalMsg });
    log(cycleId, 'evolution_complete', finalMsg);
    setAgentCompleted('learner', finalMsg);
  } catch (error) {
    const details = error instanceof Error ? error.message : String(error);
    setAgentError('learner', details);
    await browserSession.showWorkspace({
      title: 'Learner encountered an error',
      subtitle: details,
      lines: ['Context evolution stopped before configuration changes were finalized.'],
    });
    throw error;
  }
}
