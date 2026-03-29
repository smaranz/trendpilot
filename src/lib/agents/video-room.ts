import crypto from 'crypto';
import { Signal, getDb } from '@/lib/db';
import { GroupChatMessage } from '@/lib/agents/catalog';
import { CLAUDE_OPUS_LABEL, callClaudeOpus, extractJsonObject } from '@/lib/llm';
import { GroupChatManager } from '@/lib/group-chat-manager';

type VideoBrief = {
  signal_id?: string;
  titles?: string[];
  points?: string[];
  why_now?: string;
  video_prompt?: string;
  video_room?: unknown;
  [key: string]: unknown;
};

type VideoResearchResponse = {
  summary: string;
  recommendation: string;
  must_include: string[];
  risk: string;
};

type VideoContribution = VideoResearchResponse & {
  agent: string;
  name: string;
  focus: string;
};

type VideoSynthesis = {
  consensus: string;
  hook: string;
  beat_sheet: string[];
  visual_style: string;
  motion: string;
  editor_notes: string;
  video_prompt: string;
};

const VIDEO_RESEARCH_AGENTS = [
  {
    id: 'video_trend_scout',
    name: 'Trend Scout',
    focus: 'Find the freshest angle and the strongest why-now insight. Keep the premise tied to the actual trend signal, not generic AI hype.',
  },
  {
    id: 'video_audience_editor',
    name: 'Audience Editor',
    focus: 'Define what the audience should instantly care about, which tension matters, and what payoff the teaser needs to imply.',
  },
  {
    id: 'video_hook_writer',
    name: 'Hook Writer',
    focus: 'Create the fastest possible opening hook, first-frame caption energy, and the line of curiosity that earns the next second.',
  },
  {
    id: 'video_visual_director',
    name: 'Visual Director',
    focus: 'Design the visual language, motion, framing, and subject matter so the teaser feels specific, cinematic, and production-ready in 5 seconds.',
  },
  {
    id: 'video_showrunner',
    name: 'Showrunner',
    focus: 'Keep the room coherent, protect the strongest idea, and identify what the final rendered teaser absolutely must deliver.',
  },
];

function log(cycleId: number, agentName: string, action: string, details: string) {
  const db = getDb();
  db.prepare(
    'INSERT INTO agent_logs (id, agent_name, action, context_layer, details, cycle_id) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), agentName, action, 'video', details, cycleId);
}

function parseBrief(contentBrief: string | null): VideoBrief {
  if (!contentBrief) {
    return {};
  }

  try {
    const parsed = JSON.parse(contentBrief) as VideoBrief;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    return { raw_content_brief: contentBrief };
  }

  return {};
}

function buildRoomContext(messages: GroupChatMessage[]): string {
  return messages
    .map((message) => `[${message.agent.toUpperCase()}]: ${message.content}`)
    .join('\n');
}

function fallbackResearch(agentName: string, signal: Signal, brief: VideoBrief): VideoResearchResponse {
  const titleIdea = brief.titles?.[0] ?? signal.title;
  const mustInclude = [
    titleIdea,
    brief.points?.[0] ?? 'Show the practical payoff immediately.',
    brief.why_now ?? 'Make the timing feel immediate and culturally relevant.',
  ].filter(Boolean);

  return {
    summary: `${agentName} fallback: anchor the teaser around "${signal.title}" and keep the visual payoff obvious in the first second.`,
    recommendation: `Use "${titleIdea}" as the lead angle and keep the teaser focused on one concrete promise.`,
    must_include: mustInclude.slice(0, 3),
    risk: 'Avoid generic futurism, vague productivity claims, or scenes that hide the actual idea.',
  };
}

function formatResearchMessage(research: VideoResearchResponse): string {
  return [
    `Summary: ${research.summary}`,
    `Recommendation: ${research.recommendation}`,
    `Must include: ${research.must_include.join(' | ') || 'None'}`,
    `Avoid: ${research.risk}`,
  ].join('\n');
}

function fallbackSynthesis(signal: Signal, brief: VideoBrief, contributions: VideoContribution[]): VideoSynthesis {
  const mustInclude = contributions.flatMap((item) => item.must_include).filter(Boolean).slice(0, 4);
  const hook = contributions[2]?.recommendation ?? `Open with the most surprising payoff of "${signal.title}".`;

  return {
    consensus: `Lead with a concrete payoff from "${signal.title}" and make the why-now angle visible immediately.`,
    hook,
    beat_sheet: [
      'Frame 1: hard-stop visual with an on-screen hook',
      'Frame 2: reveal the trend payoff or workflow shift',
      'Frame 3: land on a memorable, high-contrast closing image',
    ],
    visual_style: contributions[3]?.recommendation ?? 'High-contrast, fast-cut, cinematic product realism with clear subject framing.',
    motion: 'Quick push-in, one decisive transition, no wasted setup shots.',
    editor_notes: mustInclude.length > 0 ? `Carry forward: ${mustInclude.join(' | ')}` : 'Keep the edit tight and singular.',
    video_prompt: brief.video_prompt ?? `Create a sharp 5-second teaser about "${signal.title}" with a strong opening hook, fast motion, and a visually obvious payoff.`,
  };
}

export async function runCollaborativeVideoRoom(
  cycleId: number,
  signal: Signal,
  chatManager: GroupChatManager,
): Promise<string | null> {
  const db = getDb();
  const brief = parseBrief(signal.content_brief);
  const roomMessages: GroupChatMessage[] = [];
  const contributions: VideoContribution[] = [];

  const roomOpenMessage = {
    agent: 'system',
    role: 'system',
    content: `Opening a five-agent ${CLAUDE_OPUS_LABEL} video room for "${signal.title}". The team is researching the angle together before render.`,
    signalId: signal.id,
    signalTitle: signal.title,
  };

  roomMessages.push({ ...roomOpenMessage, timestamp: new Date().toISOString() });
  chatManager.addMessage(roomOpenMessage);
  log(cycleId, 'system', 'video_room_open', `Opened five-agent video room for "${signal.title}"`);

  for (const agent of VIDEO_RESEARCH_AGENTS) {
    const systemPrompt = `You are ${agent.name}, one of five ${CLAUDE_OPUS_LABEL} video agents collaborating in a shared production room.
Your lane: ${agent.focus}

Read the AGENT GROUP CHAT CONTEXT and actively build on the earlier ideas. Do not repeat obvious points. Think like a producer helping render a 5-second social teaser that must feel current and specific.

Return JSON only:
{
  "summary": "1-2 sentences for the room",
  "recommendation": "one concrete direction",
  "must_include": ["item 1", "item 2", "item 3"],
  "risk": "single biggest failure mode"
}`;

    const userPrompt = [
      `Signal title: ${signal.title}`,
      `Source: ${signal.source}`,
      `Source URL: ${signal.url ?? 'N/A'}`,
      `Relevance score: ${signal.relevance_score ?? 'N/A'}`,
      `Virality score: ${signal.virality_score ?? 'N/A'}`,
      `Existing brief JSON: ${JSON.stringify(brief, null, 2)}`,
    ].join('\n');

    const result = await callClaudeOpus(chatManager, systemPrompt, userPrompt, {
      context: buildRoomContext(roomMessages),
      maxTokens: 650,
    });

    const parsed =
      extractJsonObject<VideoResearchResponse>(result) ??
      fallbackResearch(agent.name, signal, brief);

    const contribution: VideoContribution = {
      agent: agent.id,
      name: agent.name,
      focus: agent.focus,
      summary: parsed.summary,
      recommendation: parsed.recommendation,
      must_include: Array.isArray(parsed.must_include) ? parsed.must_include.slice(0, 3) : [],
      risk: parsed.risk,
    };

    contributions.push(contribution);

    const message = {
      agent: agent.id,
      role: agent.id,
      model: CLAUDE_OPUS_LABEL,
      content: formatResearchMessage(contribution),
      signalId: signal.id,
      signalTitle: signal.title,
    };

    roomMessages.push({ ...message, timestamp: new Date().toISOString() });
    chatManager.addMessage(message);
    log(cycleId, agent.id, 'video_research', `${signal.title}: ${contribution.summary}`);
  }

  const synthesisPrompt = `You are the Showrunner. The five-agent room has already debated the concept.

Use the AGENT GROUP CHAT CONTEXT as the working transcript and lock one final production direction for a 5-second teaser.

Return JSON only:
{
  "consensus": "single-sentence decision",
  "hook": "the first-frame hook",
  "beat_sheet": ["beat 1", "beat 2", "beat 3"],
  "visual_style": "visual direction",
  "motion": "camera/edit motion",
  "editor_notes": "execution notes",
  "video_prompt": "final text prompt for the video renderer"
}`;

  const synthesisUserPrompt = [
    `Signal title: ${signal.title}`,
    `Source: ${signal.source}`,
    `Existing brief JSON: ${JSON.stringify(brief, null, 2)}`,
    'Lock the final render prompt now.',
  ].join('\n');

  const synthesis =
    extractJsonObject<VideoSynthesis>(
      await callClaudeOpus(chatManager, synthesisPrompt, synthesisUserPrompt, {
        context: buildRoomContext(roomMessages),
        maxTokens: 900,
      })
    ) ?? fallbackSynthesis(signal, brief, contributions);

  const finalPrompt = synthesis.video_prompt?.trim() || brief.video_prompt?.trim() || null;

  const mergedBrief: VideoBrief = {
    ...brief,
    video_prompt: finalPrompt ?? undefined,
    video_room: {
      model: 'claude-opus-4-6',
      generated_at: new Date().toISOString(),
      contributions,
      synthesis: {
        ...synthesis,
        video_prompt: finalPrompt,
      },
    },
  };

  db.prepare('UPDATE signals SET content_brief = ?, video_prompt = ? WHERE id = ?')
    .run(JSON.stringify(mergedBrief), finalPrompt, signal.id);

  const consensusMessage = {
    agent: 'video_showrunner',
    role: 'video_showrunner',
    model: CLAUDE_OPUS_LABEL,
    content: [
      `Consensus: ${synthesis.consensus}`,
      `Hook: ${synthesis.hook}`,
      `Beat sheet: ${synthesis.beat_sheet.join(' -> ')}`,
      `Prompt locked for render.`,
    ].join('\n'),
    signalId: signal.id,
    signalTitle: signal.title,
  };

  chatManager.addMessage(consensusMessage);
  log(cycleId, 'video_showrunner', 'video_consensus', `${signal.title}: ${synthesis.consensus}`);

  return finalPrompt;
}
