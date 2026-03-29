import { invokeOpenClawBrowserTool } from '@/lib/openclaw';
import { RawSignal } from './reddit';

const GOOGLE_TRENDS_URL = 'https://trends.google.com/trending?geo=US';

function parseVolume(raw: string) {
  const normalized = raw.trim().toUpperCase();
  const match = normalized.match(/^([0-9,.]+)([KM])?\+?$/);
  if (!match) {
    return 100;
  }

  const base = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(base)) {
    return 100;
  }

  if (match[2] === 'M') {
    return Math.round(base * 1_000_000);
  }

  if (match[2] === 'K') {
    return Math.round(base * 1_000);
  }

  return Math.round(base);
}

export async function fetchGoogleTrends(): Promise<RawSignal[]> {
  let targetId: string | null = null;

  try {
    const opened = await invokeOpenClawBrowserTool<{ targetId?: string }>({
      action: 'open',
      profile: 'openclaw',
      targetUrl: GOOGLE_TRENDS_URL,
    });
    targetId = opened.details?.targetId || null;

    await new Promise((resolve) => setTimeout(resolve, 2500));

    const snapshot = await invokeOpenClawBrowserTool({
      action: 'snapshot',
      profile: 'openclaw',
      snapshotFormat: 'ai',
      targetId: targetId || undefined,
      maxChars: 16000,
    });

    const content = snapshot.unwrappedText || snapshot.text || JSON.stringify(snapshot.details ?? {});
    return parseTrendsFromSnapshot(content);
  } catch (error) {
    console.error('Google Trends fetch error (OpenClaw):', error);
    return [];
  } finally {
    if (targetId) {
      await invokeOpenClawBrowserTool({
        action: 'close',
        profile: 'openclaw',
        targetId,
      }).catch(() => undefined);
    }
  }
}

function parseTrendsFromSnapshot(content: string): RawSignal[] {
  const signals: RawSignal[] = [];
  const seen = new Set<string>();
  const rowPattern =
    /Select row\s+(.+?)\s+([0-9,.]+[KM]?\+?)\s+([0-9,]+%)\s+\d+\s+(?:minute|minutes|hour|hours|day|days)\s+ago/gi;

  for (const match of Array.from(content.matchAll(rowPattern))) {
    const cleanTitle = (match[1] || '').trim().replace(/\s+/g, ' ');
    if (!cleanTitle || cleanTitle.length < 3) {
      continue;
    }

    const key = cleanTitle.toLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    signals.push({
      title: cleanTitle,
      source: 'google_trends',
      url: GOOGLE_TRENDS_URL,
      raw_score: parseVolume(match[2] || '100'),
    });

    if (signals.length >= 10) {
      break;
    }
  }

  if (signals.length > 0) {
    return signals;
  }

  const lines = content.split('\n').filter((line: string) => line.trim().length > 10);
  for (const line of lines.slice(0, 20)) {
    const cleanTitle = line.replace(/[0-9,.]+[KM]?\+?\s*(searches|search volume)?/gi, '').trim();
    if (!cleanTitle || cleanTitle.length > 200) {
      continue;
    }

    const key = cleanTitle.toLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    const volumeMatch = line.match(/([0-9,.]+[KM]?\+?)/i);
    signals.push({
      title: cleanTitle,
      source: 'google_trends',
      url: GOOGLE_TRENDS_URL,
      raw_score: parseVolume(volumeMatch?.[1] || '100'),
    });
  }

  return signals;
}
