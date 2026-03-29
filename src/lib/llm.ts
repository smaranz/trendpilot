import { AugmentLanguageModel, type AugmentCredentials, resolveAugmentCredentials } from '@augmentcode/auggie-sdk';
import { generateText } from 'ai';
import { GroupChatManager } from '@/lib/group-chat-manager';

export const GPT54_MODEL = process.env.AUGGIE_GPT_MODEL || 'gpt-5-4';
export const GPT54_LABEL = 'GPT-5.4 via Auggie';
export const CLAUDE_OPUS_MODEL = process.env.AUGGIE_CLAUDE_MODEL || 'claude-opus-4-6';
export const CLAUDE_OPUS_LABEL = 'Claude Opus 4.6 via Auggie';

export type LLMCallOptions = {
  /** Pre-built context string; when omitted the manager's full context is used. */
  context?: string;
  maxTokens?: number;
};

let augmentCredentialsPromise: Promise<AugmentCredentials> | null = null;
const AUGGIE_MAX_RETRIES = 3;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableAuggieError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const normalized = message.toLowerCase();

  return (
    normalized.includes('fetch failed') ||
    normalized.includes('terminated') ||
    normalized.includes('network') ||
    normalized.includes('timed out') ||
    normalized.includes('timeout') ||
    normalized.includes('econnreset') ||
    normalized.includes('socket hang up')
  );
}

async function getAugmentCredentials(): Promise<AugmentCredentials> {
  if (!augmentCredentialsPromise) {
    augmentCredentialsPromise = resolveAugmentCredentials().catch((error) => {
      augmentCredentialsPromise = null;
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Auggie credentials are required for AI calls. Run "auggie login" or set AUGMENT_SESSION_AUTH / AUGMENT_API_TOKEN and AUGMENT_API_URL. Original error: ${message}`
      );
    });
  }

  return augmentCredentialsPromise;
}

async function callAuggieModel(
  modelId: string,
  systemPrompt: string,
  userPrompt: string,
  context: string,
  maxTokens: number,
): Promise<string> {
  const credentials = await getAugmentCredentials();

  let lastError: unknown = null;
  for (let attempt = 1; attempt <= AUGGIE_MAX_RETRIES; attempt += 1) {
    try {
      const model = new AugmentLanguageModel(modelId, credentials);
      const { text } = await generateText({
        model,
        system: systemPrompt,
        prompt: `AGENT GROUP CHAT CONTEXT:\n${context}\n\n---\n\nCURRENT TASK:\n${userPrompt}`,
        maxOutputTokens: maxTokens,
      });

      return text;
    } catch (error) {
      lastError = error;
      if (!isRetryableAuggieError(error) || attempt === AUGGIE_MAX_RETRIES) {
        throw error;
      }

      await sleep(750 * attempt);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Auggie call failed for model ${modelId}.`);
}

export function extractJsonObject<T>(raw: string): T | null {
  const normalized = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  const start = normalized.indexOf('{');
  const end = normalized.lastIndexOf('}');

  if (start === -1 || end === -1 || end < start) {
    return null;
  }

  try {
    return JSON.parse(normalized.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

/**
 * Call GPT-5.4 through Auggie with group-chat context injected from the provided manager.
 */
export async function callGPT54(
  chatManager: GroupChatManager,
  systemPrompt: string,
  userPrompt: string,
  options?: LLMCallOptions,
): Promise<string> {
  const ctx = options?.context ?? chatManager.buildContext();
  return callAuggieModel(GPT54_MODEL, systemPrompt, userPrompt, ctx, options?.maxTokens ?? 500);
}

/**
 * Call Claude Opus 4.6 through Auggie with group-chat context injected from the provided manager.
 */
export async function callClaudeOpus(
  chatManager: GroupChatManager,
  systemPrompt: string,
  userPrompt: string,
  options?: LLMCallOptions,
): Promise<string> {
  const ctx = options?.context ?? chatManager.buildContext();
  return callAuggieModel(CLAUDE_OPUS_MODEL, systemPrompt, userPrompt, ctx, options?.maxTokens ?? 2000);
}
