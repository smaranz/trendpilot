'use client';

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

export function SourceWeightsChart({ weights }: { weights: Record<string, number> }) {
  const data = Object.entries(weights).map(([name, value]) => ({
    name: name.replace('_', ' '),
    weight: Math.round(value * 100),
  }));

  return (
    <div className="bg-dark border border-yellow-dim p-4 card-glow">
      <h3 className="font-mono text-sm text-yellow-muted mb-4 uppercase tracking-widest">Source Weights</h3>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#FFD60015" />
          <XAxis dataKey="name" tick={{ fill: '#FFD60066', fontSize: 10, fontFamily: 'monospace' }} />
          <YAxis tick={{ fill: '#FFD60066', fontSize: 10, fontFamily: 'monospace' }} domain={[0, 100]} />
          <Tooltip
            contentStyle={{ background: '#1a1a1a', border: '1px solid #FFD60033', fontFamily: 'monospace', fontSize: 12 }}
            labelStyle={{ color: '#FFD600' }}
            itemStyle={{ color: '#FFD600' }}
          />
          <Bar dataKey="weight" fill="#FFD600" radius={[2, 2, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
