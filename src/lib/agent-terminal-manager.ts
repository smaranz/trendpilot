import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import { updateAgentTerminal } from '@/lib/agent-monitor';

const MAX_OUTPUT_LINES = 140;
const MAX_OUTPUT_CHARS = 16000;

type RunCommandOptions = {
  cwd?: string;
  env?: Record<string, string>;
  note?: string;
};

type TerminalState = {
  output: string[];
  child: ChildProcessWithoutNullStreams | null;
  command: string | null;
  cwd: string | null;
};

export interface AgentTerminalSession {
  agentId: string;
  beginCommand(command: string, opts?: { cwd?: string; note?: string }): Promise<void>;
  appendOutput(text: string): void;
  complete(exitCode?: number, note?: string): void;
  fail(message: string, exitCode?: number): void;
  runCommand(command: string, opts?: RunCommandOptions): Promise<number>;
  close(): Promise<void>;
}

function trimOutput(lines: string[]) {
  const next = [...lines];
  while (next.length > MAX_OUTPUT_LINES) {
    next.shift();
  }

  while (next.join('\n').length > MAX_OUTPUT_CHARS && next.length > 1) {
    next.shift();
  }

  return next;
}

function splitOutput(text: string) {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.slice(0, 600));
}

export class TerminalSessionManager {
  private sessions = new Map<string, AgentTerminalSession>();

  async getSession(agentId: string): Promise<AgentTerminalSession> {
    const existing = this.sessions.get(agentId);
    if (existing) {
      return existing;
    }

    const state: TerminalState = {
      output: [],
      child: null,
      command: null,
      cwd: null,
    };

    const publish = (patch: {
      state?: 'idle' | 'running' | 'completed' | 'error';
      note?: string | null;
      exitCode?: number | null;
    }) => {
      updateAgentTerminal(agentId, {
        available: true,
        state: patch.state,
        command: state.command,
        cwd: state.cwd,
        note: patch.note ?? null,
        output: trimOutput(state.output),
        exitCode: patch.exitCode ?? null,
      });
    };

    const appendLines = (lines: string[]) => {
      state.output = trimOutput([...state.output, ...lines]);
      updateAgentTerminal(agentId, {
        available: true,
        command: state.command,
        cwd: state.cwd,
        output: state.output,
      });
    };

    const stopRunningChild = async () => {
      if (!state.child) {
        return;
      }

      const child = state.child;
      state.child = null;
      child.kill('SIGTERM');
      appendLines(['[previous command terminated]']);
    };

    const session: AgentTerminalSession = {
      agentId,
      beginCommand: async (command, opts) => {
        await stopRunningChild();
        state.command = command;
        state.cwd = opts?.cwd || process.cwd();
        appendLines([`$ ${command}`]);
        publish({
          state: 'running',
          note: opts?.note ?? 'Command started.',
          exitCode: null,
        });
      },
      appendOutput: (text) => {
        const lines = splitOutput(text).filter((line, index, all) => line.length > 0 || (all.length === 1 && index === 0));
        if (lines.length === 0) {
          return;
        }

        appendLines(lines);
      },
      complete: (exitCode = 0, note) => {
        state.child = null;
        publish({
          state: exitCode === 0 ? 'completed' : 'error',
          note: note ?? (exitCode === 0 ? 'Command completed.' : `Command exited with ${exitCode}.`),
          exitCode,
        });
      },
      fail: (message, exitCode = 1) => {
        state.child = null;
        appendLines([message]);
        publish({
          state: 'error',
          note: message,
          exitCode,
        });
      },
      runCommand: async (command, opts) => {
        await session.beginCommand(command, opts);

        return await new Promise<number>((resolve, reject) => {
          const child = spawn(process.env.SHELL || 'zsh', ['-lc', command], {
            cwd: opts?.cwd || process.cwd(),
            env: { ...process.env, ...opts?.env },
            stdio: 'pipe',
          });

          state.child = child;

          child.stdout.on('data', (chunk: Buffer) => {
            session.appendOutput(chunk.toString('utf8'));
          });

          child.stderr.on('data', (chunk: Buffer) => {
            session.appendOutput(chunk.toString('utf8'));
          });

          child.on('error', (error) => {
            const message = error instanceof Error ? error.message : String(error);
            session.fail(`Spawn failed: ${message}`);
            reject(error);
          });

          child.on('close', (code) => {
            const exitCode = typeof code === 'number' ? code : 1;
            session.complete(exitCode, exitCode === 0 ? opts?.note || 'Command completed.' : `Command exited with ${exitCode}.`);
            resolve(exitCode);
          });
        });
      },
      close: async () => {
        await stopRunningChild();
        updateAgentTerminal(agentId, {
          available: false,
          state: 'idle',
          command: state.command,
          cwd: state.cwd,
          note: 'Terminal session closed.',
          output: state.output,
          exitCode: null,
        });
        this.sessions.delete(agentId);
      },
    };

    this.sessions.set(agentId, session);
    updateAgentTerminal(agentId, {
      available: true,
      state: 'idle',
      command: null,
      cwd: process.cwd(),
      note: 'Terminal ready.',
      output: [],
      exitCode: null,
    });
    return session;
  }

  async closeAll(): Promise<void> {
    for (const session of Array.from(this.sessions.values())) {
      try {
        await session.close();
      } catch {
        // Best-effort cleanup.
      }
    }
    this.sessions.clear();
  }
}
