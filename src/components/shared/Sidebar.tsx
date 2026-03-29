'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const navItems = [
  { href: '/', label: 'Dashboard', icon: '◉' },
  { href: '/trends', label: 'Trends', icon: '⬆' },
  { href: '/studio', label: 'Video Studio', icon: '🎬' },
  { href: '/context', label: 'Context Engine', icon: '⚡' },
  { href: '/agents', label: 'Agents', icon: '◈' },
  { href: '/settings', label: 'Settings', icon: '⚙' },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-56 bg-dark-deep border-r border-yellow-dim flex flex-col h-full shrink-0">
      <div className="p-4 border-b border-yellow-dim">
        <h1 className="font-mono text-xl font-bold text-yellow tracking-tight">
          <span className="pulse-dot inline-block w-2 h-2 rounded-full bg-yellow mr-2" />
          TRENDPILOT
        </h1>
        <p className="text-[10px] text-yellow-muted font-mono mt-1">AI TREND RADAR v1.0</p>
      </div>

      <nav className="flex-1 py-4">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-4 py-2.5 font-mono text-sm transition-all ${
                isActive
                  ? 'bg-yellow text-black font-bold'
                  : 'text-yellow-muted hover:text-yellow hover:bg-yellow/5'
              }`}
            >
              <span className="text-base">{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-yellow-dim">
        <p className="text-[10px] text-yellow-muted font-mono">
          AUGGIE AI + REMOTION
        </p>
        <p className="text-[10px] text-yellow-muted font-mono">
          GPT-5.4 + CLAUDE OPUS 4.6
        </p>
      </div>
    </aside>
  );
}
