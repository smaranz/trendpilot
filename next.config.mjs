import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';

const baseConfig = {
  experimental: {
    serverComponentsExternalPackages: [
      '@remotion/bundler',
      '@remotion/renderer',
      'remotion',
    ],
  },
};

export default function nextConfig(phase) {
  return {
    ...baseConfig,
    // Keep dev and production builds isolated so a running dev server
    // does not mutate the production artifacts used by `next start`.
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
  };
}
