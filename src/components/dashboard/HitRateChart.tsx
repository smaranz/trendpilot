'use client';

import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

type CycleData = {
  id: number;
  hit_rate: number | null;
  signals_passed: number;
  signals_found: number;
};

export function HitRateChart({ cycles }: { cycles: CycleData[] }) {
  const data = cycles
    .filter(c => c.hit_rate !== null || c.signals_found > 0)
    .reverse()
    .map((c, i) => ({
      name: `Cycle ${i + 1}`,
      usefulRate: Math.round((c.hit_rate || 0) * 100),
      passRate: c.signals_found > 0 ? Math.round((c.signals_passed / c.signals_found) * 100) : 0,
    }));

  return (
    <div className="bg-dark border border-yellow-dim p-4 card-glow">
      <h3 className="font-mono text-sm text-yellow-muted mb-4 uppercase tracking-widest">Pipeline Quality Over Time</h3>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#FFD60015" />
          <XAxis dataKey="name" tick={{ fill: '#FFD60066', fontSize: 10, fontFamily: 'monospace' }} />
          <YAxis tick={{ fill: '#FFD60066', fontSize: 10, fontFamily: 'monospace' }} domain={[0, 100]} />
          <Tooltip
            contentStyle={{ background: '#1a1a1a', border: '1px solid #FFD60033', fontFamily: 'monospace', fontSize: 12 }}
            labelStyle={{ color: '#FFD600' }}
            itemStyle={{ color: '#FFD600' }}
          />
          <Line type="monotone" dataKey="usefulRate" stroke="#FFD600" strokeWidth={2} dot={{ fill: '#FFD600', r: 4 }} name="Useful feedback %" />
          <Line type="monotone" dataKey="passRate" stroke="#FFD60066" strokeWidth={1.5} dot={{ fill: '#FFD60066', r: 3 }} name="Signals passed %" strokeDasharray="4 4" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
