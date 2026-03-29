import fs from 'fs/promises';
import path from 'path';
import { updateAgentBrowser } from '@/lib/agent-monitor';
import { invokeOpenClawBrowserTool } from '@/lib/openclaw';

/* eslint-disable @typescript-eslint/no-explicit-any */

type AgentWorkspacePayload = {
  title: string;
  subtitle?: string;
  lines?: string[];
  footer?: string;
};

type OpenClawTab = {
  targetId: string;
  title: string;
  url: string;
  wsUrl?: string;
  type?: string;
};

type OpenClawBrowserOpenResult = OpenClawTab;

type OpenClawBrowserNavigateResult = {
  ok?: boolean;
  targetId?: string;
  url?: string;
};

type OpenClawBrowserScreenshotResult = {
  ok?: boolean;
  path?: string;
  targetId?: string;
  url?: string;
};

export interface AgentBrowserSession {
  agentId: string;
  context: any | null;
  newPage(): Promise<any | null>;
  getPage(): Promise<any | null>;
  navigate(url: string, note?: string): Promise<void>;
  showWorkspace(payload: AgentWorkspacePayload): Promise<void>;
  refreshSnapshot(note?: string): Promise<void>;
  close(): Promise<void>;
}

function escapeSvg(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function renderWorkspaceSvg(agentId: string, payload: AgentWorkspacePayload) {
  const lines = (payload.lines ?? []).filter(Boolean).slice(0, 6);
  const bodyLines = [
    payload.subtitle ?? 'Working through the next step in the TrendPilot pipeline.',
    ...lines,
    payload.footer ?? 'OpenClaw takes over whenever the agent moves into a live web page.',
  ].slice(0, 8);
  const body = bodyLines
    .map((line, index) => `<tspan x="72" dy="${index === 0 ? 0 : 30}">${escapeSvg(line)}</tspan>`)
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 1280 800">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#07111f" />
      <stop offset="55%" stop-color="#0a1525" />
      <stop offset="100%" stop-color="#02060d" />
    </linearGradient>
    <radialGradient id="glowA" cx="0" cy="0" r="1">
      <stop offset="0%" stop-color="#ffc454" stop-opacity="0.42" />
      <stop offset="100%" stop-color="#ffc454" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="glowB" cx="0" cy="0" r="1">
      <stop offset="0%" stop-color="#5bb4ff" stop-opacity="0.32" />
      <stop offset="100%" stop-color="#5bb4ff" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="1280" height="800" fill="url(#bg)" />
  <circle cx="160" cy="120" r="260" fill="url(#glowA)" />
  <circle cx="1110" cy="720" r="320" fill="url(#glowB)" />
  <rect x="36" y="30" width="1208" height="740" rx="28" fill="rgba(6,10,18,0.82)" stroke="rgba(255,210,112,0.25)" />
  <rect x="36" y="30" width="1208" height="76" rx="28" fill="rgba(255,255,255,0.04)" />
  <circle cx="86" cy="68" r="9" fill="#f6c244" />
  <text x="112" y="74" fill="#ffd778" font-size="18" font-family="Avenir Next, Trebuchet MS, sans-serif" letter-spacing="4">LIVE AGENT WORKSPACE</text>
  <text x="1124" y="74" fill="rgba(248,250,252,0.58)" font-size="16" text-anchor="end" font-family="Avenir Next, Trebuchet MS, sans-serif" letter-spacing="3">${escapeSvg(agentId.toUpperCase())}</text>
  <text x="72" y="188" fill="#f8fafc" font-size="64" font-weight="800" font-family="Avenir Next, Trebuchet MS, sans-serif">${escapeSvg(payload.title)}</text>
  <text x="72" y="258" fill="rgba(241,245,249,0.82)" font-size="28" font-family="Avenir Next, Trebuchet MS, sans-serif">${body}</text>
  <rect x="836" y="170" width="352" height="420" rx="24" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.1)" />
  <text x="876" y="218" fill="rgba(255,215,120,0.9)" font-size="18" font-family="Avenir Next, Trebuchet MS, sans-serif" letter-spacing="4">OPENCLAW</text>
  <text x="876" y="270" fill="#f8fafc" font-size="28" font-family="Avenir Next, Trebuchet MS, sans-serif">Workspace preview</text>
  <text x="876" y="320" fill="rgba(241,245,249,0.72)" font-size="22" font-family="Avenir Next, Trebuchet MS, sans-serif">
    <tspan x="876" dy="0">The agent is publishing notes locally.</tspan>
    <tspan x="876" dy="34">Once it navigates to a live page, this panel</tspan>
    <tspan x="876" dy="34">switches to an OpenClaw browser screenshot.</tspan>
  </text>
  <rect x="876" y="470" width="250" height="64" rx="18" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.09)" />
  <text x="901" y="510" fill="rgba(241,245,249,0.6)" font-size="16" font-family="Avenir Next, Trebuchet MS, sans-serif">Provider</text>
  <text x="901" y="535" fill="#f8fafc" font-size="26" font-family="Avenir Next, Trebuchet MS, sans-serif">OpenClaw Browser</text>
</svg>`;
}

export class BrowserSessionManager {
  private sessions: Map<string, AgentBrowserSession> = new Map();
  private launchError: string | null = null;
  private gatewayReadyPromise: Promise<void> | null = null;
  private readonly previewDir = path.join(process.cwd(), 'public', 'agent-browsers');

  private async ensurePreviewDir() {
    await fs.mkdir(this.previewDir, { recursive: true });
  }

  async launch(): Promise<void> {
    await this.ensureGatewayReady().catch(() => undefined);
  }

  private async ensureGatewayReady() {
    if (this.launchError) {
      throw new Error(this.launchError);
    }

    if (!this.gatewayReadyPromise) {
      this.gatewayReadyPromise = (async () => {
        await invokeOpenClawBrowserTool({
          action: 'start',
          profile: 'openclaw',
        });
      })().catch((error) => {
        this.launchError = error instanceof Error ? error.message : String(error);
        throw error;
      });
    }

    await this.gatewayReadyPromise;
  }

  private async writeWorkspacePreview(agentId: string, payload: AgentWorkspacePayload) {
    await this.ensurePreviewDir();
    const previewPath = path.join(this.previewDir, `${agentId}.svg`);
    await fs.writeFile(previewPath, renderWorkspaceSvg(agentId, payload), 'utf8');
    return `/agent-browsers/${agentId}.svg?v=${Date.now()}`;
  }

  private async syncPreviewFromOpenClawMedia(agentId: string, sourcePath: string) {
    await this.ensurePreviewDir();
    const previewPath = path.join(this.previewDir, `${agentId}.jpg`);
    await fs.copyFile(sourcePath, previewPath);
    return `/agent-browsers/${agentId}.jpg?v=${Date.now()}`;
  }

  private async listTabs(): Promise<OpenClawTab[]> {
    const result = await invokeOpenClawBrowserTool({
      action: 'tabs',
      profile: 'openclaw',
    });
    const parsed = result.json as { tabs?: OpenClawTab[] } | null;
    return Array.isArray(parsed?.tabs) ? parsed.tabs : [];
  }

  private createUnavailableSession(agentId: string): AgentBrowserSession {
    updateAgentBrowser(agentId, {
      available: false,
      mode: 'unavailable',
      note: this.launchError || 'OpenClaw browser control is not available for this environment.',
      url: null,
      title: null,
      previewUrl: null,
      provider: 'openclaw',
      profile: 'openclaw',
      targetId: null,
    });

    return {
      agentId,
      context: null,
      newPage: async () => null,
      getPage: async () => null,
      navigate: async () => undefined,
      showWorkspace: async (payload) => {
        updateAgentBrowser(agentId, {
          available: false,
          mode: 'unavailable',
          note: `${payload.title}. ${this.launchError || 'OpenClaw is unavailable.'}`,
          provider: 'openclaw',
          profile: 'openclaw',
          targetId: null,
        });
      },
      refreshSnapshot: async () => undefined,
      close: async () => {
        updateAgentBrowser(agentId, {
          available: false,
          mode: 'closed',
          note: 'Browser session closed.',
          provider: 'openclaw',
          profile: 'openclaw',
          targetId: null,
        });
        this.sessions.delete(agentId);
      },
    };
  }

  async getSession(agentId: string): Promise<AgentBrowserSession> {
    const existing = this.sessions.get(agentId);
    if (existing) {
      return existing;
    }

    try {
      await this.ensureGatewayReady();
    } catch {
      const unavailable = this.createUnavailableSession(agentId);
      this.sessions.set(agentId, unavailable);
      return unavailable;
    }

    await this.ensurePreviewDir();

    const state: {
      targetId: string | null;
      workspacePayload: AgentWorkspacePayload | null;
    } = {
      targetId: null,
      workspacePayload: null,
    };

    const syncPageState = async (note?: string) => {
      if (!state.targetId) {
        updateAgentBrowser(agentId, {
          available: true,
          mode: state.workspacePayload ? 'workspace' : 'idle',
          note: note ?? null,
          provider: 'openclaw',
          profile: 'openclaw',
          targetId: null,
        });
        return;
      }

      const shot = await invokeOpenClawBrowserTool<OpenClawBrowserScreenshotResult>({
        action: 'screenshot',
        profile: 'openclaw',
        targetId: state.targetId,
        type: 'jpeg',
      });
      const tabs = await this.listTabs();
      const tab = tabs.find((entry) => entry.targetId === state.targetId) ?? null;
      const previewUrl = shot.details?.path
        ? await this.syncPreviewFromOpenClawMedia(agentId, shot.details.path)
        : null;

      if (!tab && !shot.details?.path) {
        state.targetId = null;
      }

      updateAgentBrowser(agentId, {
        available: true,
        mode: 'page',
        note: note ?? null,
        url: tab?.url || shot.details?.url || null,
        title: tab?.title || null,
        previewUrl,
        provider: 'openclaw',
        profile: 'openclaw',
        targetId: state.targetId,
      });
    };

    const session: AgentBrowserSession = {
      agentId,
      context: {
        provider: 'openclaw',
        profile: 'openclaw',
      },
      newPage: async () => (state.targetId ? { targetId: state.targetId } : null),
      getPage: async () => (state.targetId ? { targetId: state.targetId } : null),
      navigate: async (url, note) => {
        try {
          if (!state.targetId) {
            const opened = await invokeOpenClawBrowserTool<OpenClawBrowserOpenResult>({
              action: 'open',
              profile: 'openclaw',
              targetUrl: url,
            });
            state.targetId = opened.details?.targetId || null;
          } else {
            const navigated = await invokeOpenClawBrowserTool<OpenClawBrowserNavigateResult>({
              action: 'navigate',
              profile: 'openclaw',
              targetId: state.targetId,
              targetUrl: url,
            });
            state.targetId = navigated.details?.targetId || state.targetId;
          }

          state.workspacePayload = null;
          await syncPageState(note ?? `Browsing ${url}`);
        } catch (error) {
          updateAgentBrowser(agentId, {
            available: true,
            mode: 'page',
            note: `OpenClaw navigation failed: ${error instanceof Error ? error.message : String(error)}`,
            url,
            provider: 'openclaw',
            profile: 'openclaw',
            targetId: state.targetId,
          });
        }
      },
      showWorkspace: async (payload) => {
        try {
          state.workspacePayload = payload;
          const previewUrl = await this.writeWorkspacePreview(agentId, payload);
          updateAgentBrowser(agentId, {
            available: true,
            mode: 'workspace',
            note: payload.subtitle ?? payload.title,
            url: null,
            title: payload.title,
            previewUrl,
            provider: 'openclaw',
            profile: 'openclaw',
            targetId: state.targetId,
          });
        } catch (error) {
          updateAgentBrowser(agentId, {
            available: true,
            mode: 'workspace',
            note: `Workspace preview failed: ${error instanceof Error ? error.message : String(error)}`,
            provider: 'openclaw',
            profile: 'openclaw',
            targetId: state.targetId,
          });
        }
      },
      refreshSnapshot: async (note) => {
        try {
          if (state.targetId) {
            await syncPageState(note);
            return;
          }

          if (state.workspacePayload) {
            const previewUrl = await this.writeWorkspacePreview(agentId, state.workspacePayload);
            updateAgentBrowser(agentId, {
              available: true,
              mode: 'workspace',
              note: note ?? state.workspacePayload.subtitle ?? state.workspacePayload.title,
              title: state.workspacePayload.title,
              previewUrl,
              provider: 'openclaw',
              profile: 'openclaw',
              targetId: null,
            });
          }
        } catch (error) {
          updateAgentBrowser(agentId, {
            available: true,
            note: `Snapshot refresh failed: ${error instanceof Error ? error.message : String(error)}`,
            provider: 'openclaw',
            profile: 'openclaw',
            targetId: state.targetId,
          });
        }
      },
      close: async () => {
        try {
          if (state.targetId) {
            await invokeOpenClawBrowserTool({
              action: 'close',
              profile: 'openclaw',
              targetId: state.targetId,
            }).catch(() => undefined);
          }
        } finally {
          state.targetId = null;
          updateAgentBrowser(agentId, {
            available: true,
            mode: 'closed',
            note: 'Browser session closed.',
            provider: 'openclaw',
            profile: 'openclaw',
            targetId: null,
          });
          this.sessions.delete(agentId);
        }
      },
    };

    this.sessions.set(agentId, session);
    updateAgentBrowser(agentId, {
      available: true,
      mode: 'idle',
      note: 'OpenClaw browser session initialized. Waiting for activity.',
      provider: 'openclaw',
      profile: 'openclaw',
      targetId: null,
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

  get isLaunched(): boolean {
    return this.gatewayReadyPromise !== null && this.launchError === null;
  }

  get activeSessions(): number {
    return this.sessions.size;
  }
}
