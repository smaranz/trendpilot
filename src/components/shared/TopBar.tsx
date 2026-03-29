'use client';

import { ScanButton } from './ScanButton';

export function TopBar() {
  return (
    <header className="h-14 border-b border-yellow-dim bg-dark-deep flex items-center justify-between px-6 shrink-0">
      <div className="flex items-center gap-4">
        <span className="font-mono text-xs text-yellow-muted">
          {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
        </span>
        <span className="font-mono text-xs text-yellow-muted">|</span>
        <span className="font-mono text-xs text-yellow-muted">MULTIMODAL FRONTIER HACKATHON</span>
      </div>
      <ScanButton />
    </header>
  );
}
