import { NextResponse } from 'next/server';
import { getDb, Cycle } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const db = getDb();
  const cycles = db.prepare('SELECT * FROM cycles ORDER BY id DESC').all() as Cycle[];
  return NextResponse.json(cycles);
}
