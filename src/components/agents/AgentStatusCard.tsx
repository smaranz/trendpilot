'use client';

type AgentExecutionStatus = 'idle' | 'running' | 'completed' | 'error';

const statusStyles: Record<AgentExecutionStatus, string> = {
  idle: 'border-yellow/20 bg-yellow/5 text-yellow-muted',
  running: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  completed: 'border-green-500/30 bg-green-500/10 text-green-300',
  error: 'border-red-500/30 bg-red-500/10 text-red-300',
};

export function AgentStatusCard({
  name,
  model,
  layer,
  icon,
  logCount,
  status = 'idle',
  currentAction = 'Waiting for work',
  details = null,
  signalTitle = null,
  browserMode = null,
  browserTitle = null,
  terminalState = null,
  isSelected = false,
  onSelect,
}: {
  name: string;
  model: string;
  layer: string;
  icon: string;
  logCount: number;
  status?: AgentExecutionStatus;
  currentAction?: string | null;
  details?: string | null;
  signalTitle?: string | null;
  browserMode?: string | null;
  browserTitle?: string | null;
  terminalState?: string | null;
  isSelected?: boolean;
  onSelect?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full text-left bg-dark border p-4 card-glow transition-all ${
        isSelected ? 'border-yellow shadow-[0_0_0_1px_rgba(250,204,21,0.4)]' : 'border-yellow-dim'
      }`}
    >
      <div className="flex items-center gap-3 mb-2">
        <span className="text-xl">{icon}</span>
        <div className="min-w-0 flex-1">
          <h4 className="font-mono text-sm text-yellow font-bold">{name}</h4>
          <p className="font-mono text-[10px] text-yellow-muted">{model}</p>
        </div>
        <span className={`font-mono text-[9px] px-2 py-1 border uppercase ${statusStyles[status]}`}>
          {status}
        </span>
      </div>

      <div className="space-y-2">
        <p className="font-mono text-[11px] text-yellow uppercase tracking-wide">{currentAction}</p>
        {details && (
          <p className="font-mono text-[10px] text-yellow-muted leading-relaxed">
            {details.slice(0, 180)}
          </p>
        )}
        {signalTitle && (
          <p className="font-mono text-[10px] text-yellow-muted">
            Signal: <span className="text-yellow">{signalTitle}</span>
          </p>
        )}
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-[10px] text-yellow-muted uppercase">{layer}</span>
          <span className="font-mono text-xs text-yellow">{logCount} actions</span>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-yellow/10 pt-2">
          <span className="font-mono text-[10px] text-yellow-muted uppercase">
            Browser: <span className="text-yellow">{browserMode || 'idle'}</span>
          </span>
          <span className="font-mono text-[10px] text-yellow-muted uppercase">
            Terminal: <span className="text-yellow">{terminalState || 'idle'}</span>
          </span>
        </div>
        {browserTitle && (
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-[10px] text-yellow-muted truncate">
              {browserTitle}
            </span>
          </div>
        )}
      </div>
    </button>
  );
}
