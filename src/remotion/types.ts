export const TREND_TEASER_COMPOSITION_ID = 'TrendTeaser';
export const TREND_TEASER_WIDTH = 1080;
export const TREND_TEASER_HEIGHT = 1920;
export const TREND_TEASER_FPS = 30;
export const TREND_TEASER_DURATION_IN_FRAMES = 1500; // 50 seconds

export type TrendTeaserProps = {
  signalId: string;
  title: string;
  source: string;
  headline: string;
  summary: string;
  points: string[];
  beats: string[];
  whyNow: string;
  openingFrame: string;
  onScreenText: string;
  narrationScript: string;
  cta: string;
  visualStyle: string;
  videoPrompt: string;
  narrationAudioUrl?: string | null;
  relevanceScore: number | null;
  viralityScore: number | null;
};

export const DEFAULT_TREND_TEASER_PROPS: TrendTeaserProps = {
  signalId: '',
  title: '',
  source: '',
  headline: '',
  summary: '',
  points: [],
  beats: [],
  whyNow: '',
  openingFrame: '',
  onScreenText: '',
  narrationScript: '',
  cta: '',
  visualStyle: '',
  videoPrompt: '',
  narrationAudioUrl: '',
  relevanceScore: null,
  viralityScore: null,
};
