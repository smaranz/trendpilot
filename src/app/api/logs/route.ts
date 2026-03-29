import { NextRequest, NextResponse } from 'next/server';
import { getDb, AgentLog } from '@/lib/db';

export async function GET(req: NextRequest) {
  const db = getDb();
  const { searchParams } = new URL(req.url);
  const contextLayer = searchParams.get('context_layer');
  const agentName = searchParams.get('agent_name');
  const cycleId = searchParams.get('cycle_id');

  let query = 'SELECT * FROM agent_logs WHERE 1=1';
  const params: (string | number)[] = [];

  if (contextLayer) {
    query += ' AND context_layer = ?';
    params.push(contextLayer);
  }
  if (agentName) {
    query += ' AND agent_name = ?';
    params.push(agentName);
  }
  if (cycleId) {
    query += ' AND cycle_id = ?';
    params.push(Number(cycleId));
  }

  query += ' ORDER BY created_at DESC LIMIT 100';

  const logs = db.prepare(query).all(...params) as AgentLog[];
  return NextResponse.json(logs);
}
