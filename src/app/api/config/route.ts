import { NextRequest, NextResponse } from 'next/server';
import { getDb, AgentConfig } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const db = getDb();
  const config = db.prepare('SELECT * FROM agent_config WHERE id = 1').get() as AgentConfig;
  return NextResponse.json({
    ...config,
    source_weights: JSON.parse(config.source_weights),
    niche_keywords: JSON.parse(config.niche_keywords),
    context_rules: JSON.parse(config.context_rules),
  });
}

export async function PUT(req: NextRequest) {
  const db = getDb();
  const body = await req.json();

  const updates: string[] = [];
  const params: (string | number)[] = [];

  if (body.niche !== undefined) {
    updates.push('niche = ?');
    params.push(body.niche);
  }
  if (body.niche_keywords !== undefined) {
    updates.push('niche_keywords = ?');
    params.push(JSON.stringify(body.niche_keywords));
  }
  if (body.relevance_threshold !== undefined) {
    updates.push('relevance_threshold = ?');
    params.push(body.relevance_threshold);
  }
  if (body.source_weights !== undefined) {
    updates.push('source_weights = ?');
    params.push(JSON.stringify(body.source_weights));
  }
  if (body.context_rules !== undefined) {
    updates.push('context_rules = ?');
    params.push(JSON.stringify(body.context_rules));
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
  }

  updates.push("updated_at = datetime('now')");
  updates.push('updated_by = ?');
  params.push('user');
  params.push(1);

  db.prepare(`UPDATE agent_config SET ${updates.join(', ')} WHERE id = ?`).run(...params);

  const config = db.prepare('SELECT * FROM agent_config WHERE id = 1').get() as AgentConfig;
  return NextResponse.json({
    ...config,
    source_weights: JSON.parse(config.source_weights),
    niche_keywords: JSON.parse(config.niche_keywords),
    context_rules: JSON.parse(config.context_rules),
  });
}
