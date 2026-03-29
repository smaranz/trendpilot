import { Composition } from 'remotion';
import { TrendTeaser } from './TrendTeaser';
import {
  DEFAULT_TREND_TEASER_PROPS,
  TREND_TEASER_COMPOSITION_ID,
  TREND_TEASER_DURATION_IN_FRAMES,
  TREND_TEASER_FPS,
  TREND_TEASER_HEIGHT,
  TREND_TEASER_WIDTH,
} from './types';

export const RemotionRoot = () => {
  return (
    <Composition
      id={TREND_TEASER_COMPOSITION_ID}
      component={TrendTeaser}
      durationInFrames={TREND_TEASER_DURATION_IN_FRAMES}
      fps={TREND_TEASER_FPS}
      width={TREND_TEASER_WIDTH}
      height={TREND_TEASER_HEIGHT}
      defaultProps={DEFAULT_TREND_TEASER_PROPS}
    />
  );
};
