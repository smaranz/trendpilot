import { getDb, AgentConfig, Signal } from '@/lib/db';
import { callClaudeOpus } from '@/lib/llm';
import { GroupChatManager } from '@/lib/group-chat-manager';
import { AgentBrowserSession } from '@/lib/browser-session-manager';
import { setAgentCompleted, setAgentError, setAgentRunning } from '@/lib/agent-monitor';
import crypto from 'crypto';

function log(cycleId: number, action: string, details: string) {
  const db = getDb();
  db.prepare(
    'INSERT INTO agent_logs (id, agent_name, action, context_layer, details, cycle_id) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), 'strategist', action, 'enrichment', details, cycleId);
}

export async function runStrategist(
  cycleId: number,
  chatManager: GroupChatManager,
  browserSession: AgentBrowserSession,
): Promise<void> {
  const db = getDb();
  const config = db.prepare('SELECT * FROM agent_config WHERE id = 1').get() as AgentConfig;

  const scoredSignals = db.prepare(
    'SELECT * FROM signals WHERE cycle_id = ? AND status = ?'
  ).all(cycleId, 'scored') as Signal[];

  setAgentRunning(
    'strategist',
    'Reviewing scored signals',
    `Preparing content briefs for ${scoredSignals.length} scored candidates.`
  );

  if (scoredSignals.length === 0) {
    await browserSession.showWorkspace({
      title: 'No signals to brief',
      subtitle: 'Nothing passed the analyst threshold this cycle.',
      lines: ['The strategist is idle until a stronger signal batch passes scoring.'],
    });
    chatManager.addMessage({
      agent: 'strategist',
      role: 'strategist',
      model: 'Claude Opus 4.6',
      content: 'No signals passed scoring threshold. Nothing to brief this cycle.',
    });
    setAgentCompleted('strategist', 'No signals passed the scoring threshold.');
    return;
  }

  const signalList = scoredSignals.map(s =>
    `- ID: ${s.id} | "${s.title}" | Source: ${s.source} | Relevance: ${s.relevance_score} | Virality: ${s.virality_score}`
  ).join('\n');

  const strongestSignal = [...scoredSignals].sort((a, b) => {
    return (b.relevance_score ?? 0) + (b.virality_score ?? 0) - ((a.relevance_score ?? 0) + (a.virality_score ?? 0));
  })[0];

  if (strongestSignal?.url) {
    await browserSession.navigate(strongestSignal.url, `Reviewing strongest scored signal: ${strongestSignal.title}`);
  } else {
    await browserSession.showWorkspace({
      title: 'Building creator briefs',
      subtitle: strongestSignal?.title || 'Reviewing the scored shortlist.',
      lines: scoredSignals.slice(0, 4).map((signal) => `${signal.title} (${signal.source})`),
    });
  }

  const systemPrompt = `You are a content strategist and senior trend analyst. You're reviewing the work of your colleague (GPT-5.4) who found and scored signals.

Look at the group chat. For the signals that passed, do TWO things:

A) CRITIQUE: Are any scores too high or too low given the creator's niche? Flag any signals GPT-5.4 may have mis-scored. Be specific.

B) GENERATE BRIEFS: For each passed signal, create a content brief for a YouTube Short explainer video:
  - 3 punchy YouTube Short title ideas (hook-first, curiosity-driven)
  - 3 talking points (concrete, insight-rich, not generic)
  - Why NOW (1-2 sentences explaining the exact timing)
  - narration_script: A complete spoken narration script for the YouTube Short (~120-140 words). Structure it as:
      Hook (5s, one surprising or bold statement to grab attention)
      Concept (15s, explain what this trend is in plain terms)
      Key insights (20s, weave in the 3 talking points naturally as spoken sentences)
      Why now (10s, the timing explanation)
      CTA (5s, "Follow for more trends like this")
    Write it as natural spoken English with no markdown, no bullet points — exactly as it would be read aloud.

Creator niche: ${config.niche}

Format as JSON: {
  "critique": "...",
  "briefs": [{ "signal_id": "...", "titles": [...], "points": [...], "why_now": "...", "narration_script": "..." }]
}`;

  const userPrompt = `Signals that passed scoring:\n${signalList}`;

  try {
    const result = await callClaudeOpus(chatManager, systemPrompt, userPrompt);

    // Try to parse JSON from response (may be wrapped in markdown)
    let parsed: { critique?: string; briefs?: Array<{ signal_id: string; titles: string[]; points: string[]; why_now: string; narration_script?: string }> };
    try {
      const jsonMatch = result.match(/\{[\s\S]*\}/);
      parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : { critique: '', briefs: [] };
    } catch {
      parsed = { critique: result, briefs: [] };
    }

    // Update signals with briefs
    for (const brief of parsed.briefs || []) {
      const briefJson = JSON.stringify(brief);
      db.prepare('UPDATE signals SET content_brief = ?, status = ? WHERE id = ?')
        .run(briefJson, 'briefed', brief.signal_id);
    }

    // Log critique if present
    if (parsed.critique) {
      log(cycleId, 'critique', parsed.critique);
    }

    const topBrief = parsed.briefs?.[0];
    const critiqueSnippet = parsed.critique ? parsed.critique.slice(0, 150) : 'No critique needed.';

    const msg = `Reviewed ${scoredSignals.length} signals. ${critiqueSnippet}. Generated briefs for ${parsed.briefs?.length || 0}. Strongest recommendation: "${topBrief ? scoredSignals.find(s => s.id === topBrief.signal_id)?.title || 'top signal' : 'none'}" — ${topBrief?.why_now || 'N/A'}`;

    await browserSession.showWorkspace({
      title: 'Briefs generated',
      subtitle: topBrief ? (scoredSignals.find((signal) => signal.id === topBrief.signal_id)?.title || 'Top signal locked') : 'No final brief selected.',
      lines: [
        `Signals reviewed: ${scoredSignals.length}`,
        `Briefs created: ${parsed.briefs?.length || 0}`,
        `Critique: ${critiqueSnippet}`,
      ],
    });

    chatManager.addMessage({ agent: 'strategist', role: 'strategist', model: 'Claude Opus 4.6', content: msg });
    log(cycleId, 'briefs_complete', msg);
    setAgentCompleted('strategist', msg, {
      signalId: topBrief?.signal_id || null,
      signalTitle: topBrief ? (scoredSignals.find((signal) => signal.id === topBrief.signal_id)?.title || null) : null,
    });
  } catch (e) {
    console.error('Strategist error:', e);
    const details = e instanceof Error ? e.message : String(e);
    setAgentError('strategist', details);
    await browserSession.showWorkspace({
      title: 'Strategist encountered an error',
      subtitle: details,
      lines: ['Brief generation failed before final output could be saved.'],
    });
    chatManager.addMessage({
      agent: 'strategist',
      role: 'strategist',
      model: 'Claude Opus 4.6',
      content: 'Error generating briefs. Will retry next cycle.',
    });
  }
}
