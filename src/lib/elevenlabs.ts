import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import fs from 'fs/promises';

let client: ElevenLabsClient | null = null;

const DEFAULT_VOICE_ID = 'EXAVITQu4vr4xnSDxMaL';

function getClient(): ElevenLabsClient {
  if (!client) {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) throw new Error('ELEVENLABS_API_KEY is not set in .env.local');
    client = new ElevenLabsClient({ apiKey });
  }
  return client;
}

function getVoiceCandidates() {
  return [
    process.env.ELEVENLABS_VOICE_ID,
    process.env.ELEVENLABS_FALLBACK_VOICE_ID,
    DEFAULT_VOICE_ID,
  ].filter((value, index, values): value is string => Boolean(value) && values.indexOf(value) === index);
}

function isRestrictedVoiceError(error: unknown) {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const candidate = error as {
    statusCode?: number;
    body?: {
      detail?: {
        code?: string;
        type?: string;
      };
    };
  };

  return candidate.statusCode === 402 && (
    candidate.body?.detail?.code === 'paid_plan_required' ||
    candidate.body?.detail?.type === 'payment_required'
  );
}

export async function generateNarrationAudio(
  script: string,
  outputPath: string,
): Promise<void> {
  const narrationClient = getClient();
  const voiceCandidates = getVoiceCandidates();
  let lastError: unknown = null;

  for (const voiceId of voiceCandidates) {
    try {
      const audioStream = await narrationClient.textToSpeech.convert(voiceId, {
        text: script,
        modelId: 'eleven_multilingual_v2',
        outputFormat: 'mp3_44100_128',
      });

      const chunks: Uint8Array[] = [];
      const reader = audioStream.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }

      await fs.writeFile(outputPath, Buffer.concat(chunks));
      return;
    } catch (error) {
      lastError = error;
      if (!isRestrictedVoiceError(error)) {
        throw error;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('ElevenLabs narration failed for every configured voice candidate.');
}
