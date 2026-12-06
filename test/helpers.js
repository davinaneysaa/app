import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, migrate } from '../src/db.js';

export function createTestDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-class-test-'));
  const dbPath = path.join(dir, 'test.db');
  const db = openDatabase(dbPath);
  migrate(db);

  return {
    db,
    cleanup() {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}
