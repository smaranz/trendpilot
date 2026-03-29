import fs from 'fs/promises';
import os from 'os';
import path from 'path';

type OpenClawContentBlock = {
  type: string;
  text?: string;
  data?: string;
  mimeType?: string;
};

type OpenClawToolEnvelope<TDetails = unknown> = {
  ok: boolean;
  result?: {
    content?: OpenClawContentBlock[];
    details?: TDetails;
  };
  error?: {
    type?: string;
    message?: string;
  };
};

export type OpenClawToolResult<TDetails = unknown> = {
  content: OpenClawContentBlock[];
  details: TDetails | null;
  text: string;
  unwrappedText: string;
  json: unknown;
  raw: OpenClawToolEnvelope<TDetails>;
};

type OpenClawGatewayConfig = {
  url: string;
  token: string | null;
};

let cachedGatewayConfigPromise: Promise<OpenClawGatewayConfig> | null = null;

function normalizeGatewayUrl(value: string | undefined) {
  const trimmed = value?.trim();
  if (!trimmed) {
    return 'http://127.0.0.1:18789';
  }

  return trimmed.replace(/\/+$/, '');
}

async function loadGatewayTokenFromConfig() {
  try {
    const configPath = path.join(os.homedir(), '.openclaw', 'openclaw.json');
    const raw = await fs.readFile(configPath, 'utf8');
    const parsed = JSON.parse(raw) as {
      gateway?: { auth?: { token?: string } };
    };

    const token = parsed.gateway?.auth?.token;
    return typeof token === 'string' && token.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}

async function resolveGatewayConfig(): Promise<OpenClawGatewayConfig> {
  const envToken = process.env.OPENCLAW_GATEWAY_TOKEN?.trim() || null;
  return {
    url: normalizeGatewayUrl(process.env.OPENCLAW_GATEWAY_URL),
    token: envToken || (await loadGatewayTokenFromConfig()),
  };
}

export async function getOpenClawGatewayConfig() {
  if (!cachedGatewayConfigPromise) {
    cachedGatewayConfigPromise = resolveGatewayConfig();
  }

  return cachedGatewayConfigPromise;
}

function unwrapExternalContent(text: string) {
  const startMarker = '<<<EXTERNAL_UNTRUSTED_CONTENT';
  const endMarker = '<<<END_EXTERNAL_UNTRUSTED_CONTENT';
  const startIndex = text.indexOf(startMarker);
  const endIndex = text.indexOf(endMarker);

  if (startIndex === -1 || endIndex === -1 || endIndex <= startIndex) {
    return text.trim();
  }

  const afterStart = text.indexOf('\n', startIndex);
  const inner = afterStart === -1
    ? text.slice(startIndex + startMarker.length, endIndex)
    : text.slice(afterStart + 1, endIndex);
  const divider = inner.indexOf('---\n');
  const content = divider === -1 ? inner : inner.slice(divider + 4);

  return content.trim();
}

function tryParseJson(text: string) {
  if (!text.trim()) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function invokeOpenClawTool<TDetails = unknown>(
  tool: string,
  args: Record<string, unknown> = {},
): Promise<OpenClawToolResult<TDetails>> {
  const gateway = await getOpenClawGatewayConfig();
  if (!gateway.token) {
    throw new Error(
      'OpenClaw gateway token not found. Set OPENCLAW_GATEWAY_TOKEN or configure ~/.openclaw/openclaw.json.',
    );
  }

  const response = await fetch(`${gateway.url}/tools/invoke`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${gateway.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ tool, args }),
    cache: 'no-store',
  });

  const payload = (await response.json().catch(() => null)) as OpenClawToolEnvelope<TDetails> | null;

  if (!response.ok) {
    throw new Error(payload?.error?.message || `OpenClaw request failed with ${response.status}`);
  }

  if (!payload?.ok || !payload.result) {
    throw new Error(payload?.error?.message || 'OpenClaw tool invocation failed.');
  }

  const content = Array.isArray(payload.result.content) ? payload.result.content : [];
  const text = content
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text?.trim() || '')
    .filter(Boolean)
    .join('\n\n');
  const unwrappedText = unwrapExternalContent(text);

  return {
    content,
    details: (payload.result.details ?? null) as TDetails | null,
    text,
    unwrappedText,
    json: tryParseJson(unwrappedText) ?? tryParseJson(text),
    raw: payload,
  };
}

export async function invokeOpenClawBrowserTool<TDetails = unknown>(
  args: Record<string, unknown>,
) {
  return invokeOpenClawTool<TDetails>('browser', args);
}
