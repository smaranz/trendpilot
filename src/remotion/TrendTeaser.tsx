import {
  AbsoluteFill,
  Audio,
  Easing,
  interpolate,
  interpolateColors,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type { TrendTeaserProps } from './types';

const paletteBySource: Record<
  string,
  {
    accent: string;
    accentSoft: string;
    glowA: string;
    glowB: string;
    surface: string;
    border: string;
  }
> = {
  reddit: {
    accent: '#FF7A2F',
    accentSoft: '#FFD0B2',
    glowA: '#FF7A2F',
    glowB: '#FFB067',
    surface: 'rgba(255, 122, 47, 0.14)',
    border: 'rgba(255, 170, 120, 0.34)',
  },
  hackernews: {
    accent: '#FF6600',
    accentSoft: '#FFCB9D',
    glowA: '#FF6600',
    glowB: '#FFD166',
    surface: 'rgba(255, 102, 0, 0.14)',
    border: 'rgba(255, 182, 126, 0.34)',
  },
  google_trends: {
    accent: '#4DA3FF',
    accentSoft: '#CFE5FF',
    glowA: '#4DA3FF',
    glowB: '#6DE5C2',
    surface: 'rgba(77, 163, 255, 0.14)',
    border: 'rgba(137, 201, 255, 0.34)',
  },
};

const defaultPalette = {
  accent: '#61D2FF',
  accentSoft: '#D8F5FF',
  glowA: '#61D2FF',
  glowB: '#7FFFB0',
  surface: 'rgba(97, 210, 255, 0.14)',
  border: 'rgba(135, 219, 255, 0.34)',
};

function clampText(value: string, maxLength: number) {
  return value.length <= maxLength ? value : `${value.slice(0, maxLength - 1).trimEnd()}…`;
}

function splitSentences(value: string) {
  return value
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

export const TrendTeaser = ({
  title,
  source,
  headline,
  summary,
  points,
  beats,
  whyNow,
  openingFrame,
  onScreenText,
  narrationScript,
  cta,
  visualStyle,
  narrationAudioUrl,
}: TrendTeaserProps) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const palette = paletteBySource[source] ?? defaultPalette;
  const intro = spring({
    frame,
    fps,
    config: {
      damping: 18,
      stiffness: 120,
      mass: 0.9,
    },
  });
  const outro = interpolate(frame, [durationInFrames - 20, durationInFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const panelOpacity = intro * outro;
  const accentShift = Math.sin(frame / 24) * 8;
  const animatedAccent = interpolateColors(
    frame,
    [0, durationInFrames / 2, durationInFrames],
    [palette.glowA, palette.glowB, palette.glowA]
  );

  const storyCards = [
    {
      kicker: 'Top line',
      title: headline || title,
      body: summary || openingFrame || title,
    },
    {
      kicker: 'What happened',
      title: title,
      body: points[0] || summary || title,
    },
    ...points.slice(1, 3).map((point, index) => ({
      kicker: index === 0 ? 'Why it matters' : 'What to watch',
      title: point,
      body: beats[index + 1] || point,
    })),
    {
      kicker: 'Why now',
      title: 'Why this is landing right now',
      body: whyNow || summary,
    },
    {
      kicker: 'Follow',
      title: cta || 'Follow for more explainers',
      body: 'Clear, fast breakdowns of the stories shaping tech culture.',
    },
  ];

  const segmentLength = durationInFrames / storyCards.length;
  const activeCardIndex = Math.min(
    storyCards.length - 1,
    Math.max(0, Math.floor(frame / segmentLength))
  );
  const activeCard = storyCards[activeCardIndex];
  const activeSentenceList = splitSentences(narrationScript);
  const activeSentence =
    activeSentenceList.length > 0
      ? activeSentenceList[Math.min(activeSentenceList.length - 1, activeCardIndex)]
      : '';
  const audioPath = narrationAudioUrl ? narrationAudioUrl.replace(/^\//, '') : null;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#040814',
        fontFamily: '"Avenir Next", "Trebuchet MS", "Segoe UI", sans-serif',
        color: '#F8FAFC',
        overflow: 'hidden',
      }}
    >
      {audioPath ? <Audio src={staticFile(audioPath)} /> : null}

      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${18 + accentShift}% 18%, ${palette.glowA}88 0%, transparent 42%),
            radial-gradient(circle at ${82 - accentShift}% 22%, ${palette.glowB}66 0%, transparent 36%),
            radial-gradient(circle at 50% 88%, ${palette.glowA}40 0%, transparent 42%),
            linear-gradient(145deg, #081120 0%, #060B16 44%, #02050C 100%)`,
        }}
      />

      <AbsoluteFill
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)',
          backgroundSize: '72px 72px',
          opacity: 0.12,
          transform: `translateY(${Math.sin(frame / 30) * 12}px)`,
        }}
      />

      <div
        style={{
          position: 'absolute',
          inset: 52,
          borderRadius: 40,
          padding: '42px 44px',
          display: 'flex',
          flexDirection: 'column',
          background: 'linear-gradient(180deg, rgba(7,12,24,0.56), rgba(4,7,16,0.92))',
          border: `1px solid ${palette.border}`,
          boxShadow: `0 24px 90px rgba(0, 0, 0, 0.45), 0 0 80px ${palette.glowA}22`,
          backdropFilter: 'blur(18px)',
          transform: `translateY(${(1 - intro) * 36}px) scale(${0.94 + intro * 0.06})`,
          opacity: panelOpacity,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20, alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 620 }}>
            <div
              style={{
                alignSelf: 'flex-start',
                padding: '10px 18px',
                borderRadius: 999,
                background: palette.surface,
                border: `1px solid ${palette.border}`,
                fontSize: 18,
                fontWeight: 700,
                letterSpacing: '0.22em',
                textTransform: 'uppercase',
                color: palette.accentSoft,
              }}
            >
              {source.replace('_', ' ')}
            </div>
            <div
              style={{
                fontSize: 16,
                letterSpacing: '0.24em',
                textTransform: 'uppercase',
                color: 'rgba(241,245,249,0.54)',
              }}
            >
              YouTube Short Explainer
            </div>
          </div>

          <div
            style={{
              minWidth: 250,
              padding: '16px 18px',
              borderRadius: 24,
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.08)',
              fontSize: 18,
              lineHeight: 1.45,
              color: 'rgba(248,250,252,0.82)',
            }}
          >
            {clampText(onScreenText || title, 88)}
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.45fr 0.9fr',
            gap: 28,
            marginTop: 28,
            flex: 1,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div
              style={{
                fontSize: 18,
                letterSpacing: '0.24em',
                textTransform: 'uppercase',
                color: animatedAccent,
              }}
            >
              {activeCard.kicker}
            </div>

            <div
              style={{
                fontSize: 92,
                fontWeight: 800,
                lineHeight: 0.94,
                letterSpacing: '-0.06em',
                textShadow: `0 0 30px ${palette.glowA}24`,
              }}
            >
              {clampText(activeCard.title, 86)}
            </div>

            <div
              style={{
                maxWidth: 760,
                fontSize: 30,
                lineHeight: 1.3,
                color: 'rgba(241,245,249,0.84)',
              }}
            >
              {clampText(activeCard.body, 220)}
            </div>

            <div
              style={{
                marginTop: 'auto',
                padding: '22px 24px',
                borderRadius: 30,
                background: 'rgba(2, 6, 14, 0.72)',
                border: `1px solid ${palette.border}`,
                boxShadow: `0 0 40px ${palette.glowA}16`,
              }}
            >
              <div
                style={{
                  fontSize: 14,
                  letterSpacing: '0.22em',
                  textTransform: 'uppercase',
                  color: animatedAccent,
                  marginBottom: 12,
                }}
              >
                Voiceover
              </div>
              <div
                style={{
                  fontSize: 24,
                  lineHeight: 1.4,
                  color: '#F8FAFC',
                }}
              >
                {clampText(activeSentence || narrationScript || cta, 220)}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {storyCards.map((card, index) => {
              const isActive = index === activeCardIndex;
              const isPassed = index < activeCardIndex;

              return (
                <div
                  key={`${card.kicker}-${index}`}
                  style={{
                    padding: '20px 22px',
                    borderRadius: 26,
                    background: isActive
                      ? `linear-gradient(135deg, ${palette.surface}, rgba(255,255,255,0.08))`
                      : isPassed
                        ? 'rgba(255,255,255,0.05)'
                        : 'rgba(255,255,255,0.03)',
                    border: `1px solid ${isActive ? palette.border : 'rgba(255,255,255,0.08)'}`,
                    boxShadow: isActive ? `0 0 36px ${palette.glowA}16` : 'none',
                    transform: `translateX(${isActive ? 0 : 10}px)`,
                    opacity: isActive ? 1 : isPassed ? 0.72 : 0.55,
                  }}
                >
                  <div
                    style={{
                      fontSize: 14,
                      letterSpacing: '0.22em',
                      textTransform: 'uppercase',
                      color: isActive ? animatedAccent : 'rgba(241,245,249,0.54)',
                      marginBottom: 10,
                    }}
                  >
                    {card.kicker}
                  </div>
                  <div
                    style={{
                      fontSize: 25,
                      lineHeight: 1.25,
                      color: '#F8FAFC',
                    }}
                  >
                    {clampText(card.title, 82)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 22, marginTop: 28 }}>
          <div
            style={{
              height: 8,
              borderRadius: 999,
              background: 'rgba(255,255,255,0.08)',
              overflow: 'hidden',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <div
              style={{
                width: `${(frame / durationInFrames) * 100}%`,
                height: '100%',
                borderRadius: 999,
                background: `linear-gradient(90deg, ${palette.accent}, ${palette.glowB})`,
                boxShadow: `0 0 24px ${palette.glowA}`,
              }}
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1.1fr 1.3fr',
              gap: 20,
              alignItems: 'center',
            }}
          >
            <div
              style={{
                padding: '18px 20px',
                borderRadius: 24,
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              <div
                style={{
                  fontSize: 14,
                  letterSpacing: '0.22em',
                  textTransform: 'uppercase',
                  color: animatedAccent,
                  marginBottom: 10,
                }}
              >
                Story frame
              </div>
              <div
                style={{
                  fontSize: 22,
                  lineHeight: 1.35,
                  color: 'rgba(241,245,249,0.82)',
                }}
              >
                {clampText(summary || headline || title, 160)}
              </div>
            </div>
            <div
              style={{
                padding: '18px 20px',
                borderRadius: 24,
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              <div
                style={{
                  fontSize: 14,
                  letterSpacing: '0.22em',
                  textTransform: 'uppercase',
                  color: animatedAccent,
                  marginBottom: 10,
                }}
              >
                Closing beat
              </div>
              <div
                style={{
                  fontSize: 22,
                  lineHeight: 1.35,
                  color: 'rgba(241,245,249,0.82)',
                }}
              >
                {clampText(cta || visualStyle || 'Follow for more explainers like this.', 150)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
