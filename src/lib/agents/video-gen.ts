import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { generateNarrationAudio } from '@/lib/elevenlabs';
import {
  DEFAULT_TREND_TEASER_PROPS,
  type TrendTeaserProps,
  TREND_TEASER_COMPOSITION_ID,
} from '@/remotion/types';

type VideoRenderSignal = {
  id?: string;
  title?: string;
  source?: string;
  content_brief?: string | null;
  video_research?: string | null;
  video_prompt?: string | null;
  relevance_score?: number | null;
  virality_score?: number | null;
};

type StoredBrief = {
  titles?: string[];
  points?: string[];
  why_now?: string;
  video_prompt?: string;
  narration_script?: string;
};

type StoredVideoSynthesis = {
  consensus?: string;
  concept_explainer?: string;
  opening_frame?: string;
  beat_sheet?: string[];
  visual_style?: string;
  narration_hook?: string;
  on_screen_text?: string;
  narration_script?: string;
  cta?: string;
  video_prompt?: string;
  safety_notes?: string;
};

type StoredVideoResearch = {
  synthesis?: StoredVideoSynthesis;
};

type VideoRenderOptions = {
  onLog?: (line: string) => void;
};

const ENTRY_POINT = path.join(process.cwd(), 'src', 'remotion', 'index.ts');
const OUTPUT_DIR = path.join(process.cwd(), 'public', 'videos');
const AUDIO_DIR = path.join(process.cwd(), 'public', 'audio');

async function bundleRemotionProject() {
  const { bundle } = await import('@remotion/bundler');

  // Rebuild for each render so freshly generated narration assets in /public/audio
  // are visible to the Remotion bundle instead of resolving against a stale snapshot.
  return bundle({
    entryPoint: ENTRY_POINT,
    onProgress: () => undefined,
  });
}

function parseBrief(contentBrief: string | null | undefined): StoredBrief {
  if (!contentBrief) {
    return {};
  }

  try {
    const parsed = JSON.parse(contentBrief) as StoredBrief;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function parseVideoResearch(videoResearch: string | null | undefined): StoredVideoSynthesis {
  if (!videoResearch) {
    return {};
  }

  try {
    const parsed = JSON.parse(videoResearch) as StoredVideoResearch;
    return parsed?.synthesis && typeof parsed.synthesis === 'object' ? parsed.synthesis : {};
  } catch {
    return {};
  }
}

function sanitizeFilenameSegment(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);
}

function sanitizeList(values: string[] | undefined, maxItems: number) {
  return (values ?? [])
    .map((value) => value.trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

function normalizeSignal(input: string | VideoRenderSignal): VideoRenderSignal {
  if (typeof input === 'string') {
    return {
      title: input,
      source: 'system',
      video_prompt: input,
      content_brief: null,
      relevance_score: null,
      virality_score: null,
    };
  }

  return input;
}

function buildInputProps(input: string | VideoRenderSignal): TrendTeaserProps {
  const signal = normalizeSignal(input);
  const brief = parseBrief(signal.content_brief);
  const synthesis = parseVideoResearch(signal.video_research);
  const videoPrompt =
    signal.video_prompt?.trim() ||
    synthesis.video_prompt?.trim() ||
    brief.video_prompt?.trim() ||
    '';
  const title = signal.title?.trim() || DEFAULT_TREND_TEASER_PROPS.title;
  const points = sanitizeList(brief.points, 3);
  const beats = sanitizeList(synthesis.beat_sheet, 5);
  const summary =
    synthesis.concept_explainer?.trim() ||
    points[0] ||
    videoPrompt ||
    `What ${title} changes, why it matters, and why creators should care right now.`;
  const whyNow =
    brief.why_now?.trim() ||
    synthesis.consensus?.trim() ||
    videoPrompt ||
    `This shift is surfacing now, which makes ${title} worth understanding before it becomes common knowledge.`;
  const narrationScript =
    synthesis.narration_script?.trim() ||
    brief.narration_script?.trim() ||
    `Here is the short version of ${title}. This trend matters because it changes how people understand the current tech landscape right now. The first thing to notice is the concrete shift behind the headline. The second is the practical implication for creators, builders, or the products people use every day. And the third is why this is surfacing right now instead of later. If you want fast, clear breakdowns of what matters in tech, follow for more trend explainers like this.`;

  return {
    ...DEFAULT_TREND_TEASER_PROPS,
    signalId: signal.id ?? crypto.randomUUID(),
    title,
    source: signal.source ?? DEFAULT_TREND_TEASER_PROPS.source,
    headline:
      synthesis.narration_hook?.trim() ||
      brief.titles?.[0]?.trim() ||
      videoPrompt ||
      title,
    summary,
    points: points.length > 0 ? points : [summary],
    beats: beats.length > 0 ? beats : points.length > 0 ? points : [whyNow],
    whyNow,
    openingFrame:
      synthesis.opening_frame?.trim() ||
      `Open on the most unmistakable visual cue tied to ${title}.`,
    onScreenText: synthesis.on_screen_text?.trim() || title,
    narrationScript,
    cta: synthesis.cta?.trim() || 'Follow for more trend breakdowns like this.',
    visualStyle:
      synthesis.visual_style?.trim() ||
      'Premium vertical explainer with editorial pacing, clean motion graphics, and readable captions.',
    videoPrompt,
    narrationAudioUrl: null,
    relevanceScore: signal.relevance_score ?? null,
    viralityScore: signal.virality_score ?? null,
  };
}

async function ensureNarrationTrack(
  props: TrendTeaserProps,
  audioFilename: string,
  options?: VideoRenderOptions,
) {
  if (!props.narrationScript.trim()) {
    options?.onLog?.('No narration script found. Rendering without voiceover.');
    return null;
  }

  if (!process.env.ELEVENLABS_API_KEY) {
    options?.onLog?.('ELEVENLABS_API_KEY is not set. Rendering without narration audio.');
    return null;
  }

  await fs.mkdir(AUDIO_DIR, { recursive: true });
  const audioOutputPath = path.join(AUDIO_DIR, audioFilename);

  try {
    await fs.access(audioOutputPath);
    options?.onLog?.(`Narration cache hit: ${audioOutputPath}.`);
    return `/audio/${audioFilename}`;
  } catch {
    // Generate below.
  }

  try {
    options?.onLog?.('Generating narration audio with ElevenLabs.');
    await generateNarrationAudio(props.narrationScript, audioOutputPath);
    options?.onLog?.(`Narration audio ready: ${audioOutputPath}.`);
    return `/audio/${audioFilename}`;
  } catch (error) {
    options?.onLog?.(`Narration audio skipped: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

export async function generateVideoTeaser(
  input: string | VideoRenderSignal,
  options?: VideoRenderOptions,
): Promise<{
  videoUrl: string;
  narrationAudioUrl: string | null;
  generationTime: number;
  outputPath: string;
} | null>;
export async function generateVideoTeaser(
  input: string | VideoRenderSignal,
  options?: VideoRenderOptions,
): Promise<{
  videoUrl: string;
  narrationAudioUrl: string | null;
  generationTime: number;
  outputPath: string;
} | null> {
  try {
    await fs.mkdir(OUTPUT_DIR, { recursive: true });

    const inputProps = buildInputProps(input);
    options?.onLog?.(`Preparing render props for "${inputProps.title}".`);
    const contentSignature = crypto
      .createHash('sha1')
      .update(JSON.stringify(inputProps))
      .digest('hex')
      .slice(0, 12);
    const audioFilename = `${sanitizeFilenameSegment(inputProps.title) || 'trend-teaser'}-${contentSignature}.mp3`;
    inputProps.narrationAudioUrl = await ensureNarrationTrack(inputProps, audioFilename, options);
    const signature = crypto
      .createHash('sha1')
      .update(JSON.stringify(inputProps))
      .digest('hex')
      .slice(0, 12);
    const filename = `${sanitizeFilenameSegment(inputProps.title) || 'trend-teaser'}-${signature}.mp4`;
    const outputPath = path.join(OUTPUT_DIR, filename);

    try {
      await fs.access(outputPath);
      options?.onLog?.(`Cache hit: reusing ${outputPath}.`);
      return {
        videoUrl: `/videos/${filename}`,
        narrationAudioUrl: inputProps.narrationAudioUrl ?? null,
        generationTime: 0,
        outputPath,
      };
    } catch {
      // Render below if a cached output is not available.
    }

    const startedAt = performance.now();
    options?.onLog?.('Bundling Remotion project.');
    const serveUrl = await bundleRemotionProject();
    const { renderMedia, selectComposition } = await import('@remotion/renderer');
    options?.onLog?.(`Remotion bundle ready at ${serveUrl}. Selecting composition.`);
    const composition = await selectComposition({
      serveUrl,
      id: TREND_TEASER_COMPOSITION_ID,
      inputProps,
      chromeMode: 'chrome-for-testing',
      logLevel: 'error',
    });
    options?.onLog?.(`Rendering ${composition.width}x${composition.height} @ ${composition.fps}fps.`);

    await renderMedia({
      serveUrl,
      composition,
      inputProps,
      codec: 'h264',
      audioCodec: inputProps.narrationAudioUrl ? 'aac' : undefined,
      outputLocation: outputPath,
      overwrite: true,
      muted: !inputProps.narrationAudioUrl,
      chromeMode: 'chrome-for-testing',
      logLevel: 'error',
    });
    options?.onLog?.(`Render complete: ${outputPath}.`);

    return {
      videoUrl: `/videos/${filename}`,
      narrationAudioUrl: inputProps.narrationAudioUrl ?? null,
      generationTime: Math.round((performance.now() - startedAt) / 100) / 10,
      outputPath,
    };
  } catch (error) {
    options?.onLog?.(`Render error: ${error instanceof Error ? error.message : String(error)}`);
    console.error('Video generation error:', error);
    return null;
  }
}
