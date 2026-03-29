'use client';

import { useState } from 'react';

export function ScanButton() {
  const [isScanning, setIsScanning] = useState(false);
  const [phase, setPhase] = useState('');

  const runScan = async () => {
    setIsScanning(true);
    setPhase('Scout → Analyst → Strategist → Video Swarm → Learner');
    try {
      const res = await fetch('/api/scan', { method: 'POST' });
      if (!res.ok) throw new Error('Scan failed');
      setPhase('Complete!');
      // Refresh the page data
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (e) {
      console.error(e);
      setPhase('Error!');
    } finally {
      setTimeout(() => {
        setIsScanning(false);
        setPhase('');
      }, 2000);
    }
  };

  return (
    <div className="flex items-center gap-3">
      {phase && (
        <span className="font-mono text-[10px] text-yellow-muted animate-pulse">
          {phase}
        </span>
      )}
      <button
        onClick={runScan}
        disabled={isScanning}
        className="flex items-center gap-2 bg-yellow text-black font-mono font-bold text-sm px-4 py-2 hover:bg-yellow/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isScanning ? (
          <>
            <span className="animate-spin">⟳</span>
            SCANNING...
          </>
        ) : (
          <>
            <span>⟳</span>
            RUN SCAN CYCLE
          </>
        )}
      </button>
    </div>
  );
}
