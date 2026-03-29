import { NextRequest, NextResponse } from 'next/server';
import { getDb, EvolutionEntry } from '@/lib/db';

export async function GET(req: NextRequest) {
  const db = getDb();
  const { searchParams } = new URL(req.url);
  const cycleId = searchParams.get('cycle_id');

  let query = 'SELECT * FROM context_evolution_log';
  const params: number[] = [];

  if (cycleId) {
    query += ' WHERE cycle_id = ?';
    params.push(Number(cycleId));
  }

  query += ' ORDER BY created_at DESC';

  const entries = db.prepare(query).all(...params) as EvolutionEntry[];
  return NextResponse.json(entries);
}
