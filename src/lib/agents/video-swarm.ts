import crypto from 'crypto';
import { getDb, Signal } from '@/lib/db';
import {
  callClaudeOpus,
  CLAUDE_OPUS_LABEL,
  CLAUDE_OPUS_MODEL,
  extractJsonObject,
} from '@/lib/llm';
import { GroupChatManager } from '@/lib/group-chat-manager';
import { AgentTerminalSession } from '@/lib/agent-terminal-manager';
import { AgentBrowserSession } from '@/lib/browser-session-manager';
import { setAgentCompleted, setAgentError, setAgentRunning } from '@/lib/agent-monitor';
import { generateVideoTeaser } from '@/lib/agents/video-gen';

const MAX_SWARM_VIDEOS = 1;

const VIDEO_RESEARCH_AGENTS = [
  {
    key: 'video_trend_hunter',
    name: 'Trend Hunter',
    focus: 'the freshest angle, why-now framing, and the strongest trend peg',
  },
  {
    key: 'video_audience_editor',
    name: 'Audience Editor',
    focus: 'viewer hook, audience payoff, and retention mechanics for the first 5 seconds',
  },
  {
    key: 'video_visual_director',
    name: 'Visual Director',
    focus: 'visual language, motion, framing, props, and scene composition',
  },
  {
    key: 'video_platform_producer',
    name: 'Platform Producer',
    focus: 'practical production details, on-screen text, pacing, and platform-native formatting',
  },
  {
    key: 'video_quality_skeptic',
    name: 'Quality Skeptic',
    focus: 'weak claims, confusing beats, visual risks, and ways the concept could fail',
  },
] as const;

type ContentBrief = {
  titles?: string[];
  points?: string[];
  why_now?: string;
  video_prompt?: string;
  narration_script?: string;
};

type ResearchReport = {
  agentKey: string;
  agentName: string;
  focus: string;
  summary: string;
  hook: string;
  evidence: string;
  recommendation: string;
  cautions: string;
};

type DebateTurn = {
  agentKey: string;
  agentName: string;
  responseTo: string;
  stance: 'support' | 'challenge' | 'refine';
  commentary: string;
  revision: string;
  nonNegotiable: string;
};

type VideoSynthesis = {
  consensus: string;
  concept_explainer: string;
  opening_frame: string;
  beat_sheet: string[];
  visual_style: string;
  narration_hook: string;
  on_screen_text: string;
  narration_script: string;
  cta: string;
  video_prompt: string;
  safety_notes: string;
};

type VideoAgentSessions = Record<(typeof VIDEO_RESEARCH_AGENTS)[number]['key'], AgentBrowserSession>;
type VideoAgentTerminalSessions = Record<(typeof VIDEO_RESEARCH_AGENTS)[number]['key'], AgentTerminalSession>;

function log(cycleId: number, agentName: string, action: string, details: string) {
  const db = getDb();
  db.prepare(
    'INSERT INTO agent_logs (id, agent_name, action, context_layer, details, cycle_id) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), agentName, action, 'production', details, cycleId);
}

function parseContentBrief(signal: Signal): ContentBrief {
  if (!signal.content_brief) {
    return {};
  }

  try {
    return JSON.parse(signal.content_brief) as ContentBrief;
  } catch {
    return {};
  }
}

function summarizeReport(report: ResearchReport): string {
  return [
    `Opening take: ${report.summary}`,
    `Hook: ${report.hook}`,
    `Evidence: ${report.evidence}`,
    `Push: ${report.recommendation}`,
    `Risk: ${report.cautions}`,
  ].join('\n');
}

function summarizeDebateTurn(turn: DebateTurn): string {
  const stanceLabel =
    turn.stance === 'support' ? 'backs' : turn.stance === 'challenge' ? 'pushes back on' : 'sharpens';

  return [
    `Responding to ${turn.responseTo}: ${turn.agentName} ${stanceLabel} that position.`,
    `Commentary: ${turn.commentary}`,
    `Revision: ${turn.revision}`,
    `Non-negotiable: ${turn.nonNegotiable}`,
  ].join('\n');
}

async function runResearchAgent(
  chatManager: GroupChatManager,
  signal: Signal,
  brief: ContentBrief,
  priorReports: ResearchReport[],
  agent: typeof VIDEO_RESEARCH_AGENTS[number],
  browserSession: AgentBrowserSession,
): Promise<ResearchReport> {
  setAgentRunning(
    agent.key,
    `Researching ${signal.title}`,
    agent.focus,
    { signalId: signal.id, signalTitle: signal.title }
  );
  await browserSession.showWorkspace({
    title: agent.name,
    subtitle: `Researching ${signal.title}`,
    lines: [
      `Focus: ${agent.focus}`,
      `Existing hook: ${brief.video_prompt || signal.video_prompt || 'none yet'}`,
      `Relevance: ${signal.relevance_score ?? 'n/a'} | Virality: ${signal.virality_score ?? 'n/a'}`,
    ],
  });

  const systemPrompt = `You are ${agent.name}, one of five coordinated Claude Opus 4.6 via Auggie video research agents.

Your lens: ${agent.focus}

You are working in a shared video swarm. Read the current agent group chat context, build on earlier council notes, and add the strongest non-redundant guidance for a 35-55 second narrated YouTube Short explainer.

Return JSON only:
{
  "summary": "...",
  "hook": "...",
  "evidence": "...",
  "recommendation": "...",
  "cautions": "..."
}`;

  const userPrompt = `Signal: "${signal.title}"
Source: ${signal.source}
Relevance score: ${signal.relevance_score ?? 'n/a'}
Virality score: ${signal.virality_score ?? 'n/a'}

Strategist titles:
${brief.titles?.map((title) => `- ${title}`).join('\n') || '- none'}

Strategist talking points:
${brief.points?.map((point) => `- ${point}`).join('\n') || '- none'}

Why now:
${brief.why_now || 'No why-now note provided.'}

Existing production brief:
${brief.video_prompt || signal.video_prompt || 'None yet.'}

Strategist narration draft:
${brief.narration_script || 'None yet.'}

Earlier council notes:
${priorReports.length > 0 ? priorReports.map((report) => `- ${report.agentName}: ${report.summary} | Hook: ${report.hook} | Recommendation: ${report.recommendation}`).join('\n') : '- none yet'}

Return only the most useful research for your lens.`;

  try {
    const raw = await callClaudeOpus(chatManager, systemPrompt, userPrompt, {
      context: chatManager.buildContext(signal.id),
      maxTokens: 1200,
    });
    const parsed = extractJsonObject<{
      summary: string;
      hook: string;
      evidence: string;
      recommendation: string;
      cautions: string;
    }>(raw) ?? {
      summary: raw.trim() || 'No summary returned.',
      hook: 'Lean on the existing strategist framing.',
      evidence: `Signal source: ${signal.source}.`,
      recommendation: 'Keep the short specific, explanatory, and trend-led.',
      cautions: 'No explicit cautions returned.',
    };

    const report = {
      agentKey: agent.key,
      agentName: agent.name,
      focus: agent.focus,
      summary: parsed.summary,
      hook: parsed.hook,
      evidence: parsed.evidence,
      recommendation: parsed.recommendation,
      cautions: parsed.cautions,
    };

    await browserSession.showWorkspace({
      title: `${agent.name} report complete`,
      subtitle: report.summary,
      lines: [
        `Hook: ${report.hook}`,
        `Evidence: ${report.evidence}`,
        `Recommendation: ${report.recommendation}`,
        `Risk: ${report.cautions}`,
      ],
    });
    setAgentCompleted(agent.key, report.summary, { signalId: signal.id, signalTitle: signal.title });

    return report;
  } catch (error) {
    const details = error instanceof Error ? error.message : String(error);
    setAgentError(agent.key, details, { signalId: signal.id, signalTitle: signal.title });
    await browserSession.showWorkspace({
      title: `${agent.name} encountered an error`,
      subtitle: details,
      lines: ['Research stopped before the report could be completed.'],
    });
    throw error;
  }
}

async function runDebateAgent(
  chatManager: GroupChatManager,
  signal: Signal,
  reports: ResearchReport[],
  priorDebateTurns: DebateTurn[],
  agent: typeof VIDEO_RESEARCH_AGENTS[number],
  browserSession: AgentBrowserSession,
): Promise<DebateTurn> {
  setAgentRunning(
    agent.key,
    `Debating ${signal.title}`,
    `Responding to the room from the ${agent.focus} lens`,
    { signalId: signal.id, signalTitle: signal.title }
  );
  await browserSession.showWorkspace({
    title: `${agent.name} is debating`,
    subtitle: `Reacting to the room for ${signal.title}`,
    lines: [
      'Round 2: respond to another agent and tighten the final prompt.',
      ...reports.slice(0, 3).map((report) => `${report.agentName}: ${report.recommendation}`),
    ],
  });

  const otherReports = reports.filter((report) => report.agentKey !== agent.key);
  const fallbackTarget = otherReports[0]?.agentName ?? 'the room';
  const systemPrompt = `You are ${agent.name}, one of five coordinated Claude Opus 4.6 via Auggie video research agents.

Your lens: ${agent.focus}

You are in round two of a shared video swarm. Read the current group chat and the structured reports. You must directly respond to one other named agent, either supporting, challenging, or refining their idea. Make the collaboration visible and concrete.

Return JSON only:
{
  "responseTo": "name of the agent you are addressing",
  "stance": "support | challenge | refine",
  "commentary": "2-3 sentences that directly engage the other agent's point",
  "revision": "one specific change the council should make",
  "nonNegotiable": "one thing the final render absolutely must include"
}`;

  const userPrompt = `Signal: "${signal.title}"

Round 1 reports:
${reports.map((report) => `- ${report.agentName}: ${report.summary} | Hook: ${report.hook} | Recommendation: ${report.recommendation} | Risk: ${report.cautions}`).join('\n')}

Earlier round 2 replies:
${priorDebateTurns.length > 0 ? priorDebateTurns.map((turn) => `- ${turn.agentName} -> ${turn.responseTo}: ${turn.commentary} | Revision: ${turn.revision}`).join('\n') : '- none yet'}

Directly address one named agent and push the room forward.`;

  try {
    const raw = await callClaudeOpus(chatManager, systemPrompt, userPrompt, {
      context: chatManager.buildContext(signal.id),
      maxTokens: 900,
    });
    const parsed = extractJsonObject<{
      responseTo: string;
      stance: 'support' | 'challenge' | 'refine';
      commentary: string;
      revision: string;
      nonNegotiable: string;
    }>(raw) ?? {
      responseTo: fallbackTarget,
      stance: 'refine',
      commentary: `${agent.name} is refining the strongest earlier direction so the final short lands faster and explains the concept more clearly.`,
      revision: 'Compress the concept to one opening hook and one unmistakable payoff.',
      nonNegotiable: `Keep the ${agent.focus} angle visible in frame one.`,
    };

    const stance =
      parsed.stance === 'support' || parsed.stance === 'challenge' || parsed.stance === 'refine'
        ? parsed.stance
        : 'refine';
    const turn = {
      agentKey: agent.key,
      agentName: agent.name,
      responseTo: parsed.responseTo?.trim() || fallbackTarget,
      stance,
      commentary: parsed.commentary,
      revision: parsed.revision,
      nonNegotiable: parsed.nonNegotiable,
    };

    await browserSession.showWorkspace({
      title: `${agent.name} debate logged`,
      subtitle: `${turn.agentName} -> ${turn.responseTo}`,
      lines: [
        `Stance: ${turn.stance}`,
        turn.commentary,
        `Revision: ${turn.revision}`,
        `Must keep: ${turn.nonNegotiable}`,
      ],
    });
    setAgentCompleted(agent.key, `Debate complete: ${turn.responseTo}`, {
      signalId: signal.id,
      signalTitle: signal.title,
    });

    return turn;
  } catch (error) {
    const details = error instanceof Error ? error.message : String(error);
    setAgentError(agent.key, details, { signalId: signal.id, signalTitle: signal.title });
    await browserSession.showWorkspace({
      title: `${agent.name} debate error`,
      subtitle: details,
      lines: ['Round 2 ended before the collaboration note could be posted.'],
    });
    throw error;
  }
}

async function synthesizeVideoPlan(
  chatManager: GroupChatManager,
  signal: Signal,
  brief: ContentBrief,
  reports: ResearchReport[],
  debateTurns: DebateTurn[],
): Promise<VideoSynthesis> {
  const systemPrompt = `You are the collective voice of a five-agent Claude Opus 4.6 via Auggie video council.

Review the group chat plus the structured reports and debate turns. Merge them into one aligned YouTube Short explainer plan.

This is NOT a vague teaser prompt. The final output must be a production-ready explainer package for a short-form vertical video that teaches the concept clearly, keeps retention high, and sounds like a creator who actually understands the topic.

Requirements:
- Explain the concept in plain English before escalating into insights.
- Keep the narration specific, confident, and natural to speak aloud.
- Make the beat sheet visual and editorial, not abstract.
- The final "video_prompt" must read like a high-end production brief with scene direction, pacing, overlays, subject matter, and quality bar.
- The narration should fit a 35-55 second YouTube Short.

Return JSON only:
{
  "consensus": "...",
  "concept_explainer": "...",
  "opening_frame": "...",
  "beat_sheet": ["...", "...", "...", "..."],
  "visual_style": "...",
  "narration_hook": "...",
  "on_screen_text": "...",
  "narration_script": "...",
  "cta": "...",
  "video_prompt": "...",
  "safety_notes": "..."
}`;

  const userPrompt = `Signal: "${signal.title}"
Source: ${signal.source}
Relevance score: ${signal.relevance_score ?? 'n/a'}
Virality score: ${signal.virality_score ?? 'n/a'}

Strategist draft brief:
- Titles: ${brief.titles?.join(' | ') || 'none'}
- Talking points: ${brief.points?.join(' | ') || 'none'}
- Why now: ${brief.why_now || 'none'}
- Narration draft: ${brief.narration_script || 'none'}

Agent reports:
${reports.map((report) => `- ${report.agentName}: ${report.summary} | Hook: ${report.hook} | Recommendation: ${report.recommendation} | Risk: ${report.cautions}`).join('\n')}

Round 2 debate:
${debateTurns.map((turn) => `- ${turn.agentName} -> ${turn.responseTo} (${turn.stance}): ${turn.commentary} | Revision: ${turn.revision} | Must keep: ${turn.nonNegotiable}`).join('\n') || '- none'}

Produce one final video plan, a polished narration script, and a production-grade renderer brief.`;

  const raw = await callClaudeOpus(chatManager, systemPrompt, userPrompt, {
    context: chatManager.buildContext(signal.id),
    maxTokens: 2200,
  });

  return extractJsonObject<VideoSynthesis>(raw) ?? {
    consensus: `Lead with the concrete shift inside "${signal.title}" and explain why it matters before the viewer can swipe away.`,
    concept_explainer: `Explain what "${signal.title}" actually means in plain English, then turn that explanation into a tighter creator takeaway.`,
    opening_frame: `Open on a bold, documentary-style frame that makes "${signal.title}" feel urgent and real rather than abstract.`,
    beat_sheet: [
      'Hook the viewer with the most surprising plain-English takeaway.',
      'Explain the concept in one crisp visual scene with readable overlays.',
      'Move through the strongest two insights with fast editorial pacing.',
      'Land on a why-now takeaway and a clean creator CTA.',
    ],
    visual_style: 'Documentary-meets-tech editorial: kinetic but legible, cinematic but information-dense, with premium motion graphics and clean caption hierarchy.',
    narration_hook: `Most people are missing what "${signal.title}" actually changes.`,
    on_screen_text: signal.title,
    narration_script:
      brief.narration_script ||
      `Here’s why ${signal.title} matters more than it sounds. In plain English, this trend signals a meaningful shift in how the tech world is moving right now. The real story is not the headline alone, it is what changes underneath it for builders, creators, and the products people use every day. The first takeaway is the immediate practical impact. The second is the larger strategic signal hiding behind the news. And the third is why this is surfacing right now instead of six months ago. If you follow fast-moving tech shifts, this is the kind of signal worth understanding early. Follow for more trend breakdowns like this.`,
    cta: 'Follow for more trend breakdowns like this.',
    video_prompt: [
      `Create a premium vertical YouTube Short explainer about "${signal.title}".`,
      `Goal: explain the concept clearly for a smart general tech audience, not just tease it.`,
      `Structure: hard-stop hook, plain-English concept breakdown, two to three fast insights, why-now payoff, confident CTA.`,
      `Visual language: cinematic editorial graphics, documentary realism, high-contrast overlays, strong typographic hierarchy, platform-native pacing.`,
      `Keep the scenes specific to the concept and avoid generic AI neon imagery, vague futurism, or empty hype shots.`,
      `The edit should feel like a creator unpacking a trend with authority in under a minute.`,
    ].join('\n'),
    safety_notes: 'Avoid unverifiable claims or over-specific facts.',
  };
}

async function researchAndGenerateSignalVideo(
  cycleId: number,
  signal: Signal,
  chatManager: GroupChatManager,
  browserSessions: VideoAgentSessions,
  terminalSessions: VideoAgentTerminalSessions,
): Promise<boolean> {
  const db = getDb();
  const brief = parseContentBrief(signal);

  chatManager.addMessage({
    agent: 'system',
    role: 'system',
    content: `Video swarm deployed for "${signal.title}". Five Claude Opus 4.6 via Auggie agents are researching hooks, visuals, narration, production, and failure modes before they commit to a final Shorts explainer package.`,
    signalId: signal.id,
    signalTitle: signal.title,
  });
  log(cycleId, 'video_swarm', 'swarm_started', `Starting 5-agent research swarm for "${signal.title}".`);

  const reports: ResearchReport[] = [];
  for (const agent of VIDEO_RESEARCH_AGENTS) {
    const report = await runResearchAgent(
      chatManager,
      signal,
      brief,
      reports,
      agent,
      browserSessions[agent.key],
    );
    reports.push(report);

    chatManager.addMessage({
      agent: report.agentKey,
      role: report.agentKey,
      model: CLAUDE_OPUS_LABEL,
      content: summarizeReport(report),
      signalId: signal.id,
      signalTitle: signal.title,
    });
    log(cycleId, report.agentKey, 'research_report', `${report.agentName} returned guidance for "${signal.title}".`);
  }

  chatManager.addMessage({
    agent: 'system',
    role: 'system',
    content: `Round 1 is complete for "${signal.title}". Round 2 is now forcing direct agent-to-agent responses before the final render prompt is locked.`,
    signalId: signal.id,
    signalTitle: signal.title,
  });

  const debateTurns: DebateTurn[] = [];
  for (const agent of VIDEO_RESEARCH_AGENTS) {
    const turn = await runDebateAgent(
      chatManager,
      signal,
      reports,
      debateTurns,
      agent,
      browserSessions[agent.key],
    );
    debateTurns.push(turn);

    chatManager.addMessage({
      agent: turn.agentKey,
      role: turn.agentKey,
      model: CLAUDE_OPUS_LABEL,
      content: summarizeDebateTurn(turn),
      signalId: signal.id,
      signalTitle: signal.title,
    });
    log(cycleId, turn.agentKey, 'debate_turn', `${turn.agentName} responded to ${turn.responseTo} for "${signal.title}".`);
  }

  chatManager.addMessage({
    agent: 'video_council',
    role: 'video_council',
    model: CLAUDE_OPUS_LABEL,
    content: `The five research agents have argued through "${signal.title}" in two rounds. Synthesizing one shared Shorts explainer plan now.`,
    signalId: signal.id,
    signalTitle: signal.title,
  });

  const synthesis = await synthesizeVideoPlan(chatManager, signal, brief, reports, debateTurns);
  const researchArtifact = JSON.stringify({
    model: CLAUDE_OPUS_MODEL,
    model_label: CLAUDE_OPUS_LABEL,
    generated_at: new Date().toISOString(),
    agents: reports,
    debate: debateTurns,
    synthesis,
  });

  db.prepare(
    'UPDATE signals SET video_research = ?, video_prompt = ?, video_generation_model = ?, status = ? WHERE id = ?'
  ).run(researchArtifact, synthesis.video_prompt, CLAUDE_OPUS_LABEL, 'video_researched', signal.id);

  chatManager.addMessage({
    agent: 'video_council',
    role: 'video_council',
    model: CLAUDE_OPUS_LABEL,
    content: `Consensus for "${signal.title}": ${synthesis.consensus}\nOpening frame: ${synthesis.opening_frame}\nPrompt: ${synthesis.video_prompt}`,
    signalId: signal.id,
    signalTitle: signal.title,
  });
  log(cycleId, 'video_council', 'synthesis_complete', `Finalized collaborative prompt for "${signal.title}".`);

  const renderTerminal = terminalSessions.video_platform_producer;
  await renderTerminal.beginCommand(`remotion render "${signal.title}"`, {
    cwd: process.cwd(),
    note: `Rendering narrated explainer short for "${signal.title}".`,
  });
  renderTerminal.appendOutput(
    [
      `signal_id=${signal.id}`,
      `source=${signal.source}`,
      `prompt=${synthesis.video_prompt}`,
    ].join('\n'),
  );

  const videoResult = await generateVideoTeaser({
    id: signal.id,
    title: signal.title,
    source: signal.source,
    content_brief: signal.content_brief,
    video_research: researchArtifact,
    video_prompt: synthesis.video_prompt,
    relevance_score: signal.relevance_score,
    virality_score: signal.virality_score,
  }, {
    onLog: (line) => renderTerminal.appendOutput(line),
  });
  if (!videoResult) {
    renderTerminal.fail(`Render failed for "${signal.title}".`);
    db.prepare('UPDATE signals SET video_url = NULL, video_narration_url = NULL, status = ? WHERE id = ?')
      .run('video_failed', signal.id);
    chatManager.addMessage({
      agent: 'system',
      role: 'system',
      content: `Video render failed for "${signal.title}" after collaborative planning. The shared research artifact is still stored on the signal.`,
      signalId: signal.id,
      signalTitle: signal.title,
    });
    log(cycleId, 'video_swarm', 'render_failed', `Video render failed for "${signal.title}".`);
    return false;
  }

  renderTerminal.appendOutput(
    [
      `video_url=${videoResult.videoUrl}`,
      `output_path=${videoResult.outputPath}`,
      `generation_time=${videoResult.generationTime}s`,
    ].join('\n'),
  );
  renderTerminal.complete(0, `Video ready at ${videoResult.videoUrl}.`);

  db.prepare('UPDATE signals SET video_url = ?, video_narration_url = ?, status = ? WHERE id = ?')
    .run(videoResult.videoUrl, videoResult.narrationAudioUrl, 'video_ready', signal.id);

  chatManager.addMessage({
    agent: 'system',
    role: 'system',
    content: `🎬 Explainer short generated for "${signal.title}" — ${videoResult.videoUrl}. Narrated vertical render ready. Generation time: ${videoResult.generationTime}s.`,
    signalId: signal.id,
    signalTitle: signal.title,
    videoUrl: videoResult.videoUrl,
  });
  log(cycleId, 'video_swarm', 'render_complete', `Video ready for "${signal.title}" at ${videoResult.videoUrl}.`);

  return true;
}

export async function runSelectedSignalVideo(
  cycleId: number,
  signalId: string,
  chatManager: GroupChatManager,
  browserSessions: VideoAgentSessions,
  terminalSessions: VideoAgentTerminalSessions,
): Promise<boolean> {
  const db = getDb();
  const signal = db.prepare('SELECT * FROM signals WHERE id = ?').get(signalId) as Signal | undefined;

  if (!signal) {
    throw new Error(`Signal ${signalId} was not found.`);
  }

  if (!signal.content_brief) {
    throw new Error(`Signal "${signal.title}" does not have a strategist brief yet.`);
  }

  return researchAndGenerateSignalVideo(
    cycleId,
    signal,
    chatManager,
    browserSessions,
    terminalSessions,
  );
}

export async function runVideoSwarm(
  cycleId: number,
  chatManager: GroupChatManager,
  browserSessions: VideoAgentSessions,
  terminalSessions: VideoAgentTerminalSessions,
): Promise<number> {
  const db = getDb();
  const signals = db.prepare(
    `SELECT * FROM signals
     WHERE cycle_id = ? AND status = ?
     ORDER BY COALESCE(relevance_score, 0) + COALESCE(virality_score, 0) DESC, created_at DESC
     LIMIT ?`
  ).all(cycleId, 'briefed', MAX_SWARM_VIDEOS) as Signal[];

  if (signals.length === 0) {
    for (const agent of VIDEO_RESEARCH_AGENTS) {
      await browserSessions[agent.key].showWorkspace({
        title: `${agent.name} is idle`,
        subtitle: 'No briefed signals were available for production this cycle.',
        lines: ['The production swarm is waiting for a briefed signal to research.'],
      });
      setAgentCompleted(agent.key, 'No briefed signals were available for video generation.');
    }
    chatManager.addMessage({
      agent: 'system',
      role: 'system',
      content: 'No briefed signals were available for the collaborative video swarm this cycle.',
    });
    log(cycleId, 'video_swarm', 'swarm_skipped', 'No briefed signals were available for video generation.');
    return 0;
  }

  let completed = 0;
  for (const signal of signals) {
    const success = await researchAndGenerateSignalVideo(
      cycleId,
      signal,
      chatManager,
      browserSessions,
      terminalSessions,
    );
    if (success) {
      completed += 1;
    }
  }

  return completed;
}
