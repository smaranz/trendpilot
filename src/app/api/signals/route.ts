import { NextRequest, NextResponse } from 'next/server';
import { getDb, Signal } from '@/lib/db';

export async function GET(req: NextRequest) {
  const db = getDb();
  const { searchParams } = new URL(req.url);
  const cycleId = searchParams.get('cycle_id');
  const status = searchParams.get('status');
  const sort = searchParams.get('sort') || 'created_at';

  let query = 'SELECT * FROM signals WHERE 1=1';
  const params: (string | number)[] = [];

  if (cycleId) {
    query += ' AND cycle_id = ?';
    params.push(Number(cycleId));
  }
  if (status && status !== 'all') {
    query += ' AND status = ?';
    params.push(status);
  }

  const validSorts = ['created_at', 'relevance_score', 'virality_score', 'raw_score'];
  const sortCol = validSorts.includes(sort) ? sort : 'created_at';
  query += ` ORDER BY ${sortCol} DESC`;

  const signals = db.prepare(query).all(...params) as Signal[];
  return NextResponse.json(signals);
}

export async function PATCH(req: NextRequest) {
  const db = getDb();
  const body = await req.json();
  const { id, feedback } = body;

  if (!id || !feedback) {
    return NextResponse.json({ error: 'id and feedback required' }, { status: 400 });
  }

  db.prepare('UPDATE signals SET feedback = ? WHERE id = ?').run(feedback, id);
  const signal = db.prepare('SELECT * FROM signals WHERE id = ?').get(id);
  return NextResponse.json(signal);
}
