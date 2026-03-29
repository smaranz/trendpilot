export type GroupChatMessage = {
  agent: string;
  role: string;
  content: string;
  timestamp: string;
  model?: string | null;
  signalId?: string | null;
  signalTitle?: string | null;
  videoUrl?: string | null;
};

export type AgentDescriptor = {
  id: string;
  name: string;
  model: string;
  layer: string;
  icon: string;
  tone: 'system' | 'gpt' | 'claude' | 'video';
};

const AGENT_CATALOG: Record<string, AgentDescriptor> = {
  system: {
    id: 'system',
    name: 'System',
    model: 'Runtime',
    layer: 'system',
    icon: '◎',
    tone: 'system',
  },
  scout: {
    id: 'scout',
    name: 'Scout',
    model: 'GPT-5.4 via Auggie',
    layer: 'selection',
    icon: '🔍',
    tone: 'gpt',
  },
  analyst: {
    id: 'analyst',
    name: 'Analyst',
    model: 'GPT-5.4 via Auggie',
    layer: 'enrichment',
    icon: '📊',
    tone: 'gpt',
  },
  strategist: {
    id: 'strategist',
    name: 'Strategist',
    model: 'Claude Opus 4.6 via Auggie',
    layer: 'enrichment',
    icon: '🧠',
    tone: 'claude',
  },
  learner: {
    id: 'learner',
    name: 'Learner',
    model: 'Claude Opus 4.6 via Auggie',
    layer: 'evolution',
    icon: '📈',
    tone: 'claude',
  },
  video_trend_hunter: {
    id: 'video_trend_hunter',
    name: 'Trend Hunter',
    model: 'Claude Opus 4.6 via Auggie',
    layer: 'production',
    icon: '🔭',
    tone: 'video',
  },
  video_audience_editor: {
    id: 'video_audience_editor',
    name: 'Audience Editor',
    model: 'Claude Opus 4.6 via Auggie',
    layer: 'production',
    icon: '🎯',
    tone: 'video',
  },
  video_visual_director: {
    id: 'video_visual_director',
    name: 'Visual Director',
    model: 'Claude Opus 4.6 via Auggie',
    layer: 'production',
    icon: '🎬',
    tone: 'video',
  },
  video_platform_producer: {
    id: 'video_platform_producer',
    name: 'Platform Producer',
    model: 'Claude Opus 4.6 via Auggie',
    layer: 'production',
    icon: '📱',
    tone: 'video',
  },
  video_quality_skeptic: {
    id: 'video_quality_skeptic',
    name: 'Quality Skeptic',
    model: 'Claude Opus 4.6 via Auggie',
    layer: 'production',
    icon: '🛡️',
    tone: 'video',
  },
  video_council: {
    id: 'video_council',
    name: 'Video Council',
    model: 'Claude Opus 4.6 via Auggie',
    layer: 'production',
    icon: '🧩',
    tone: 'video',
  },
};

export const AGENT_STATUS_ORDER = [
  'scout',
  'analyst',
  'strategist',
  'video_trend_hunter',
  'video_audience_editor',
  'video_visual_director',
  'video_platform_producer',
  'video_quality_skeptic',
  'learner',
].map((id) => AGENT_CATALOG[id]);

function humanizeAgentId(id: string): string {
  return id
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function getAgentDescriptor(id: string, role?: string): AgentDescriptor {
  return (
    AGENT_CATALOG[id] ??
    (role ? AGENT_CATALOG[role] : undefined) ?? {
      id,
      name: humanizeAgentId(id || role || 'agent'),
      model: 'Unknown',
      layer: 'production',
      icon: '•',
      tone: 'video',
    }
  );
}

function compactContent(content: string, maxLength = 400): string {
  return content.length > maxLength ? `${content.slice(0, maxLength - 3)}...` : content;
}

export function formatChatContext(messages: GroupChatMessage[]): string {
  return messages
    .slice(-14)
    .map((message) => {
      const descriptor = getAgentDescriptor(message.agent, message.role);
      const signalTag = message.signalTitle ? ` | ${message.signalTitle}` : '';
      return `[${descriptor.name}${signalTag}]: ${compactContent(message.content)}`;
    })
    .join('\n');
}
