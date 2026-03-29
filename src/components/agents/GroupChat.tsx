'use client';

import { getAgentDescriptor, GroupChatMessage } from '@/lib/agents/catalog';

const toneStyles = {
  gpt: 'bg-sky-500/10 border-sky-500/30',
  claude: 'bg-yellow/5 border-yellow-dim',
  video: 'bg-orange-500/10 border-orange-400/30',
  system: 'bg-dark border-yellow-dim',
} as const;

function isCritique(content: string) {
  const value = content.toLowerCase();
  return (
    value.includes('critique') ||
    value.includes('underscored') ||
    value.includes('mis-scored') ||
    value.includes('disagree')
  );
}

export function GroupChat({ messages }: { messages: GroupChatMessage[] }) {
  return (
    <div className="flex-1 overflow-auto space-y-3 p-4 bg-dark-deep border border-yellow-dim min-h-0">
      {messages.map((msg, i) => {
        const descriptor = getAgentDescriptor(msg.agent, msg.role);
        const isSystem = descriptor.tone === 'system';
        const isVideoSwarmRole = descriptor.layer === 'production';
        const hasCritique = isCritique(msg.content);
        const videoUrl = msg.videoUrl || msg.content.match(/\/videos\/[^\s'"]+/)?.[0];

        if (isSystem) {
          return (
            <div key={i} className="flex justify-center">
              <div className="bg-dark border border-yellow-dim px-4 py-2 max-w-2xl">
                <p className="font-mono text-xs text-yellow-muted text-center">{msg.content}</p>
                {msg.signalTitle && (
                  <p className="font-mono text-[10px] text-yellow text-center mt-2 uppercase">
                    {msg.signalTitle}
                  </p>
                )}
                {videoUrl && (
                  <div className="mt-2">
                    <video src={videoUrl} controls className="w-full border border-yellow-dim" />
                  </div>
                )}
              </div>
            </div>
          );
        }

        return (
          <div key={i} className={`flex ${descriptor.tone === 'gpt' ? 'justify-start' : 'justify-end'}`}>
            <div className={`max-w-[70%] ${hasCritique ? 'border-2 border-yellow' : ''}`}>
              <div className={`px-4 py-3 border ${toneStyles[descriptor.tone]}`}>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="text-sm">{descriptor.icon}</span>
                  <span className="font-mono text-[10px] font-bold text-yellow">
                    {descriptor.name.toUpperCase()} | {descriptor.model.toUpperCase()}
                  </span>
                  <span className="font-mono text-[9px] text-yellow-muted">
                    {new Date(msg.timestamp).toLocaleTimeString()}
                  </span>
                  {msg.signalTitle && (
                    <span className="font-mono text-[9px] bg-black/30 text-yellow-muted px-1.5 py-0.5 border border-yellow/10">
                      {msg.signalTitle}
                    </span>
                  )}
                  {isVideoSwarmRole && (
                    <span className="font-mono text-[9px] bg-yellow/10 text-yellow px-1.5 py-0.5 border border-yellow/20">
                      VIDEO SWARM
                    </span>
                  )}
                  {hasCritique && (
                    <span className="font-mono text-[9px] bg-yellow text-black px-1.5 py-0.5 font-bold">
                      CROSS-MODEL LEARNING
                    </span>
                  )}
                </div>
                <p className="font-mono text-xs text-yellow whitespace-pre-wrap leading-relaxed">{msg.content}</p>
              </div>
            </div>
          </div>
        );
      })}

      {messages.length === 0 && (
        <div className="text-center py-12">
          <p className="font-mono text-sm text-yellow-muted">No group chat messages yet.</p>
          <p className="font-mono text-xs text-yellow-muted mt-2">Run a scan cycle to see agents communicate.</p>
        </div>
      )}

    </div>
  );
}
