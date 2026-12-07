import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/app.js';
import { migrate } from '../src/db.js';
import { seedDemo } from '../src/seed.js';
import { createTestDb } from './helpers.js';

test('health endpoint responds 200', async () => {
  const server = createServer();

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/health`);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('root redirects to login when there is no session', async () => {
  const server = createServer();

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/`, { redirect: 'manual' });

    assert.equal(response.status, 303);
    assert.equal(response.headers.get('location'), '/login');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('static assets are served for the UI', async () => {
  const server = createServer();

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();
    const assets = [
      ['/styles.css', '.bottom-nav'],
      ['/app.js', 'data-parallax'],
      ['/lottie-init.js', 'loadAnimation'],
      ['/animations/empty-tasks.json', '"layers"'],
    ];

    for (const [path, marker] of assets) {
      const response = await fetch(`http://127.0.0.1:${port}${path}`);
      assert.equal(response.status, 200, path);
      assert.ok((await response.text()).includes(marker), path);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('migrations create the schema and are idempotent', () => {
  const { db, cleanup } = createTestDb();

  try {
    const tables = db
      .prepare(
        `SELECT name
         FROM sqlite_master
         WHERE type = 'table'
           AND name IN (
             'classes',
             'users',
             'sessions',
             'tasks',
             'task_status',
             'notes',
             'comments',
             'notifications'
           )
         ORDER BY name`
      )
      .all()
      .map((row) => row.name);

    assert.deepEqual(tables, [
      'classes',
      'comments',
      'notes',
      'notifications',
      'sessions',
      'task_status',
      'tasks',
      'users',
    ]);

    assert.doesNotThrow(() => migrate(db));
  } finally {
    cleanup();
  }
});

test('seed creates the demo class and admin', () => {
  const { db, cleanup } = createTestDb();

  try {
    const result = seedDemo(db);
    const classRow = db.prepare('SELECT * FROM classes WHERE id = ?').get(result.classId);
    const admin = db.prepare('SELECT * FROM users WHERE username = ?').get('admin');

    assert.equal(classRow.code, 'XI PPLG 1');
    assert.equal(admin.role, 'admin');
    assert.equal(admin.username, 'admin');
    assert.equal(admin.nis, null);
    assert.equal(admin.email, null);
    assert.ok(admin.password_hash.startsWith('scrypt:'));
  } finally {
    cleanup();
  }
});

test('users table enforces unique NIS and email', () => {
  const { db, cleanup } = createTestDb();

  try {
    const classId = seedDemo(db).classId;
    const insertStudent = db.prepare(
      `INSERT INTO users (name, nis, email, password_hash, role, class_id)
       VALUES (?, ?, ?, ?, 'student', ?)`
    );

    insertStudent.run('Siswa A', '12345/1234.123', 'siswa@example.com', 'hash', classId);

    assert.throws(
      () => insertStudent.run('Siswa B', '12345/1234.123', 'lain@example.com', 'hash', classId),
      /UNIQUE/
    );

    assert.throws(
      () => insertStudent.run('Siswa C', '12345/9999.999', 'siswa@example.com', 'hash', classId),
      /UNIQUE/
    );
  } finally {
    cleanup();
  }
});
