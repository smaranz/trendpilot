import fs from 'node:fs/promises';
import path from 'node:path';
import Database from 'better-sqlite3';

const root = process.cwd();
const dbPath = path.join(root, 'trendpilot.db');
const mediaDirs = [
  path.join(root, 'public', 'videos'),
  path.join(root, 'public', 'audio'),
  path.join(root, 'public', 'agent-browsers'),
];

const tablesToClear = [
  'signals',
  'cycles',
  'agent_logs',
  'context_evolution_log',
  'group_chat_messages',
  'agent_runtime_state',
];

async function clearDirectory(dirPath) {
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    await Promise.all(entries.map(async (entry) => {
      const entryPath = path.join(dirPath, entry.name);
      await fs.rm(entryPath, { recursive: true, force: true });
    }));
  } catch (error) {
    if (!(error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')) {
      throw error;
    }
  }
}

async function main() {
  const db = new Database(dbPath);

  try {
    db.exec('BEGIN');
    for (const tableName of tablesToClear) {
      db.prepare(`DELETE FROM ${tableName}`).run();
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    db.close();
  }

  await Promise.all(mediaDirs.map(clearDirectory));

  console.log(`Cleared local runtime data from ${dbPath}.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
