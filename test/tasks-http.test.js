import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/app.js';
import { createTestDb } from './helpers.js';
import { seedDemo } from '../src/seed.js';
import { registerStudent } from '../src/registration.js';

const studentInput = {
  name: 'Siswa Tugas HTTP',
  nis: '12345/2025.101',
  email: 'tugas-http1@example.com',
  password: 'tugas123',
  classCode: 'XI PPLG 1',
};

const otherStudentInput = {
  ...studentInput,
  name: 'Siswa Lain',
  nis: '12345/2025.102',
  email: 'tugas-http2@example.com',
};

const taskInput = {
  title: 'Tugas HTTP',
  subject: 'Informatika',
  due_at: '2026-12-31T23:59',
  description: 'Latihan',
};

async function withServer(db, fn) {
  const server = createServer({ db });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function formData(input) {
  return new URLSearchParams(input);
}

function sidFrom(response) {
  const cookies = response.headers.getSetCookie();
  const sidCookie = cookies.find((cookie) => cookie.startsWith('sid='));
  assert.ok(sidCookie, 'expected a sid cookie');
  return sidCookie.split(';')[0];
}

async function login(base, path, input) {
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    body: formData(input),
    redirect: 'manual',
  });
  assert.equal(response.status, 303);
  return sidFrom(response);
}

async function post(base, path, sid, input) {
  return fetch(`${base}${path}`, {
    method: 'POST',
    headers: { Cookie: sid, 'content-type': 'application/x-www-form-urlencoded' },
    body: formData(input),
    redirect: 'manual',
  });
}

test('student can create, list and change task status over HTTP', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    registerStudent(db, studentInput);

    await withServer(db, async (base) => {
      const sid = await login(base, '/login', {
        identifier: studentInput.nis,
        password: studentInput.password,
      });

      const create = await post(base, '/tasks', sid, taskInput);
      assert.equal(create.status, 303);
      assert.equal(create.headers.get('location'), '/tasks?success=1');

      const task = db.prepare('SELECT * FROM tasks').get();
      assert.equal(task.title, taskInput.title);
      assert.equal(task.subject, taskInput.subject);
      assert.equal(task.created_by, db.prepare('SELECT id FROM users WHERE email = ?').get(studentInput.email).id);

      const list = await fetch(`${base}/tasks`, { headers: { Cookie: sid } });
      assert.equal(list.status, 200);
      assert.match(await list.text(), /Tugas HTTP/);

      const status = await post(base, `/tasks/${task.id}/status`, sid, { status: 'done' });
      assert.equal(status.status, 303);
      assert.equal(
        db.prepare('SELECT status FROM task_status WHERE task_id = ? AND user_id = ?').get(task.id, db.prepare('SELECT id FROM users WHERE email = ?').get(studentInput.email).id).status,
        'done'
      );

      const listAfter = await fetch(`${base}/tasks?status=done`, { headers: { Cookie: sid } });
      assert.match(await listAfter.text(), /Tugas HTTP/);
    });
  } finally {
    cleanup();
  }
});

test('invalid task input renders errors and stores nothing', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    registerStudent(db, studentInput);

    await withServer(db, async (base) => {
      const sid = await login(base, '/login', {
        identifier: studentInput.nis,
        password: studentInput.password,
      });

      const response = await post(base, '/tasks', sid, {
        title: '',
        subject: '',
        due_at: 'bukan-tanggal',
      });

      assert.equal(response.status, 400);
      const html = await response.text();
      assert.match(html, /Judul wajib diisi/);
      assert.match(html, /Mata pelajaran wajib diisi/);
      assert.match(html, /Tanggal tenggat tidak valid/);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 0);
    });
  } finally {
    cleanup();
  }
});

test('admin cannot create tasks and cannot open the create form', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    registerStudent(db, studentInput);

    await withServer(db, async (base) => {
      const sid = await login(base, '/login/admin', {
        identifier: 'admin',
        password: 'admin123',
      });

      assert.equal((await fetch(`${base}/tasks/new`, { headers: { Cookie: sid } })).status, 403);
      assert.equal((await post(base, '/tasks', sid, taskInput)).status, 403);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 0);
    });
  } finally {
    cleanup();
  }
});

test('students cannot edit or delete another student task, but teachers can', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    registerStudent(db, studentInput);
    registerStudent(db, otherStudentInput);

    await withServer(db, async (base) => {
      const owner = await login(base, '/login', {
        identifier: studentInput.nis,
        password: studentInput.password,
      });
      const create = await post(base, '/tasks', owner, taskInput);
      assert.equal(create.status, 303);
      const task = db.prepare('SELECT * FROM tasks').get();

      const other = await login(base, '/login', {
        identifier: otherStudentInput.nis,
        password: otherStudentInput.password,
      });
      assert.equal((await fetch(`${base}/tasks/${task.id}/edit`, { headers: { Cookie: other } })).status, 403);
      assert.equal((await post(base, `/tasks/${task.id}/delete`, other, {})).status, 403);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE id = ?').get(task.id).n, 1);

      const teacher = await login(base, '/login/guru', {
        identifier: '1998000001',
        password: 'guru123',
      });
      assert.equal((await fetch(`${base}/tasks/${task.id}/edit`, { headers: { Cookie: teacher } })).status, 200);

      const update = await post(
        base,
        `/tasks/${task.id}/edit`,
        teacher,
        {
          title: 'Tugas HTTP Diperbarui',
          subject: 'Informatika',
          due_at: '2027-01-15T23:59',
          description: 'Diperbarui guru',
        }
      );
      assert.equal(update.status, 303);
      assert.equal(db.prepare('SELECT title FROM tasks WHERE id = ?').get(task.id).title, 'Tugas HTTP Diperbarui');

      assert.equal(
        (await post(base, `/tasks/${task.id}/status`, teacher, { status: 'done' })).status,
        403
      );
      assert.equal(
        db.prepare('SELECT COUNT(*) AS n FROM task_status WHERE task_id = ?').get(task.id).n,
        0
      );
    });
  } finally {
    cleanup();
  }
});

test('students can delete only their own task', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    registerStudent(db, studentInput);

    await withServer(db, async (base) => {
      const sid = await login(base, '/login', {
        identifier: studentInput.nis,
        password: studentInput.password,
      });
      const create = await post(base, '/tasks', sid, taskInput);
      assert.equal(create.status, 303);
      const task = db.prepare('SELECT * FROM tasks').get();

      const deleteResponse = await post(base, `/tasks/${task.id}/delete`, sid, {});
      assert.equal(deleteResponse.status, 303);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE id = ?').get(task.id).n, 0);
    });
  } finally {
    cleanup();
  }
});

test('teacher CRUD own task and cannot change student status', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    registerStudent(db, studentInput);

    await withServer(db, async (base) => {
      const student = await login(base, '/login', {
        identifier: studentInput.nis,
        password: studentInput.password,
      });
      await post(base, '/tasks', student, taskInput);
      const studentTask = db.prepare("SELECT * FROM tasks WHERE title = ?").get(taskInput.title);
      await post(base, `/tasks/${studentTask.id}/status`, student, { status: 'done' });

      const teacher = await login(base, '/login/guru', {
        identifier: '1998000001',
        password: 'guru123',
      });

      const teacherCreate = await post(base, '/tasks', teacher, {
        ...taskInput,
        title: 'Tugas Guru',
      });
      assert.equal(teacherCreate.status, 303);
      const teacherTask = db.prepare("SELECT * FROM tasks WHERE title = 'Tugas Guru'").get();

      const update = await post(
        base,
        `/tasks/${teacherTask.id}/edit`,
        teacher,
        {
          ...taskInput,
          title: 'Tugas Guru Diperbarui',
          subject: 'Biologi',
        }
      );
      assert.equal(update.status, 303);
      assert.equal(
        db.prepare('SELECT title FROM tasks WHERE id = ?').get(teacherTask.id).title,
        'Tugas Guru Diperbarui'
      );

      const before = db.prepare('SELECT status FROM task_status WHERE task_id = ? AND user_id = ?')
        .get(studentTask.id, db.prepare('SELECT id FROM users WHERE email = ?').get(studentInput.email).id).status;
      const statusResponse = await post(base, `/tasks/${studentTask.id}/status`, teacher, { status: 'pending' });
      assert.equal(statusResponse.status, 403);
      assert.equal(
        db.prepare('SELECT status FROM task_status WHERE task_id = ? AND user_id = ?').get(studentTask.id, db.prepare('SELECT id FROM users WHERE email = ?').get(studentInput.email).id).status,
        before
      );

      const deleteResponse = await post(base, `/tasks/${teacherTask.id}/delete`, teacher, {});
      assert.equal(deleteResponse.status, 303);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE id = ?').get(teacherTask.id).n, 0);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE id = ?').get(studentTask.id).n, 1);
    });
  } finally {
    cleanup();
  }
});

test('teacher sees recap with per-student task statuses', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    registerStudent(db, studentInput);

    await withServer(db, async (base) => {
      const student = await login(base, '/login', {
        identifier: studentInput.nis,
        password: studentInput.password,
      });
      await post(base, '/tasks', student, taskInput);
      const task = db.prepare('SELECT * FROM tasks').get();
      await post(base, `/tasks/${task.id}/status`, student, { status: 'done' });

      const teacher = await login(base, '/login/guru', {
        identifier: '1998000001',
        password: 'guru123',
      });

      const recap = await fetch(`${base}/tasks/recap`, { headers: { Cookie: teacher } });
      assert.equal(recap.status, 200);
      const html = await recap.text();
      assert.match(html, /Rekap tugas/);
      assert.match(html, /Tugas HTTP/);
      assert.match(html, /Siswa Tugas HTTP/);
      assert.match(html, /Selesai/);
      assert.doesNotMatch(html, /name="(nilai|score|skor)"/i);

      const studentRecap = await fetch(`${base}/tasks/recap`, {
        headers: { Cookie: student },
      });
      assert.equal(studentRecap.status, 403);
    });
  } finally {
    cleanup();
  }
});
