import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/app.js';
import { createTestDb } from './helpers.js';
import { seedDemo } from '../src/seed.js';
import { registerStudent } from '../src/registration.js';
import { setTaskStatus } from '../src/tasks.js';
import { runReminderTick } from '../src/reminders.js';
import { createMemoryEmailSink } from '../src/notifications.js';
import { hashPassword } from '../src/password.js';

const studentA = {
  name: 'Siswa E2E A',
  nis: '12345/2025.801',
  email: 'e2e-a@example.com',
  password: 'e2e-a123',
  classCode: 'XI PPLG 1',
};

const studentB = {
  ...studentA,
  name: 'Siswa E2E B',
  nis: '12345/2025.802',
  email: 'e2e-b@example.com',
  classCode: 'X DKV 1',
};

const studentC = {
  ...studentB,
  name: 'Siswa E2E C',
  nis: '12345/2025.803',
  email: 'e2e-c@example.com',
  classCode: 'XI PPLG 1',
};

async function withServer(db, fn, emailSink = createMemoryEmailSink()) {
  const server = createServer({ db, emailSink });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    await fn(`http://127.0.0.1:${server.address().port}`, emailSink);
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
  const body = new URLSearchParams(input);
  if (!body.get('identifier') && input.nis) {
    body.set('identifier', input.nis);
  }
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    body,
    redirect: 'manual',
  });
  assert.equal(response.status, 303);
  return sidFrom(response);
}

async function post(base, path, sid, input, extraHeaders = {}) {
  return fetch(`${base}${path}`, {
    method: 'POST',
    headers: {
      Cookie: sid,
      'content-type': 'application/x-www-form-urlencoded',
      ...extraHeaders,
    },
    body: formData(input),
    redirect: 'manual',
  });
}

function user(db, id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

function addClass(db, code, name) {
  db.prepare('INSERT INTO classes (code, name) VALUES (?, ?)').run(code, name);
}

function insertTask(db, { classId, createdBy, title = 'Tugas E2E' }) {
  const info = db
    .prepare(
      `INSERT INTO tasks (class_id, title, description, subject, due_at, created_by, created_at, updated_at)
       VALUES (?, ?, '', 'Informatika', '2027-03-31T23:59', ?, datetime('now'), datetime('now'))`
    )
    .run(classId, title, createdBy);
  return Number(info.lastInsertRowid);
}

function wibToUtcDb(value) {
  const [date, time] = value.split(' ');
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute, second] = time.split(':').map(Number);
  return new Date(
    Date.UTC(year, month - 1, day, hour, minute, second) - 7 * 60 * 60 * 1000
  )
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
}

const flushEmails = () => new Promise((resolve) => setTimeout(resolve, 25));

test('V1 student end-to-end: register, tasks, filters, status, notes, share, and comments', async () => {
  const { db, cleanup } = createTestDb();
  const emailSink = createMemoryEmailSink();

  try {
    seedDemo(db);

    await withServer(db, async (base) => {
      const registerA = await fetch(`${base}/register`, {
        method: 'POST',
        body: formData(studentA),
        redirect: 'manual',
      });
      assert.equal(registerA.status, 303);
      const registerC = await fetch(`${base}/register`, {
        method: 'POST',
        body: formData(studentC),
        redirect: 'manual',
      });
      assert.equal(registerC.status, 303);

      const sidA = await login(base, '/login', studentA);
      const sidC = await login(base, '/login', studentC);

      const dashboard = await fetch(`${base}/dashboard`, { headers: { Cookie: sidA } });
      assert.equal(dashboard.status, 200);
      assert.match(await dashboard.text(), /Siswa E2E A/);

      const createTask = await post(base, '/tasks', sidA, {
        title: 'Tugas E2E Siswa',
        subject: 'Informatika',
        due_at: '2027-01-31T23:59',
        description: 'Tugas end-to-end',
      });
      assert.equal(createTask.status, 303);
      const task = db.prepare("SELECT * FROM tasks WHERE title = 'Tugas E2E Siswa'").get();
      assert.ok(task);

      const pendingList = await fetch(
        `${base}/tasks?status=pending&subject=Informatika`,
        { headers: { Cookie: sidA } }
      );
      assert.equal(pendingList.status, 200);
      assert.match(await pendingList.text(), /Tugas E2E Siswa/);

      const status = await post(base, `/tasks/${task.id}/status`, sidA, { status: 'done' });
      assert.equal(status.status, 303);
      const doneList = await fetch(`${base}/tasks?status=done`, { headers: { Cookie: sidA } });
      assert.match(await doneList.text(), /Tugas E2E Siswa/);
      const pendingAfter = await fetch(`${base}/tasks?status=pending`, {
        headers: { Cookie: sidA },
      });
      assert.doesNotMatch(await pendingAfter.text(), /Tugas E2E Siswa/);

      const createNote = await post(base, '/notes', sidA, {
        title: 'Catatan Privat E2E',
        body: 'Isi privat',
      });
      assert.equal(createNote.status, 303);
      const privateNote = db
        .prepare("SELECT * FROM notes WHERE title = 'Catatan Privat E2E'")
        .get();
      assert.equal(privateNote.shared_to_forum, 0);

      const privateDetailC = await fetch(`${base}/notes/${privateNote.id}`, {
        headers: { Cookie: sidC },
      });
      assert.equal(privateDetailC.status, 403);

      const shareNote = await post(
        base,
        `/notes/${privateNote.id}`,
        sidA,
        {
          title: 'Catatan Forum E2E',
          body: 'Isi forum',
          shared_to_forum: '1',
        }
      );
      assert.equal(shareNote.status, 303);
      const sharedNote = db.prepare("SELECT * FROM notes WHERE id = ?").get(privateNote.id);
      assert.equal(sharedNote.shared_to_forum, 1);

      const sharedDetailC = await fetch(`${base}/notes/${sharedNote.id}`, {
        headers: { Cookie: sidC },
      });
      assert.equal(sharedDetailC.status, 200);
      assert.match(await sharedDetailC.text(), /Catatan Forum E2E/);

      const comment = await post(base, `/notes/${sharedNote.id}/comments`, sidC, {
        body: 'Komentar E2E',
      });
      assert.equal(comment.status, 303);

      const noteDetailA = await fetch(`${base}/notes/${sharedNote.id}`, {
        headers: { Cookie: sidA },
      });
      assert.match(await noteDetailA.text(), /Komentar E2E/);

      const notificationsA = await fetch(`${base}/notifications`, { headers: { Cookie: sidA } });
      const notificationsHtml = await notificationsA.text();
      assert.match(notificationsHtml, /Komentar/);
      assert.match(notificationsHtml, /Catatan Forum E2E/);

      await flushEmails();
      assert.ok(
        emailSink.messages.some(
          (message) =>
            message.type === 'task' &&
            message.to === studentC.email &&
            message.subject.includes('Tugas E2E Siswa')
        )
      );
      assert.ok(
        emailSink.messages.some(
          (message) =>
            message.type === 'note' &&
            message.to === studentC.email &&
            (message.subject.includes('Catatan Forum E2E') ||
              message.text.includes('Catatan Forum E2E'))
        )
      );
      assert.ok(
        emailSink.messages.some(
          (message) =>
            message.type === 'comment' &&
            message.to === studentA.email &&
            message.text.includes('Komentar E2E')
        )
      );
    }, emailSink);
  } finally {
    cleanup();
  }
});

test('V2 teacher end-to-end: view, edit student task without status, create own task, and recap', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const studentAUser = user(db, registerStudent(db, studentA).userId);
    registerStudent(db, studentC);
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);

    await withServer(db, async (base) => {
      const sidStudent = await login(base, '/login', studentA);
      const createTask = await post(base, '/tasks', sidStudent, {
        title: 'Tugas Siswa untuk Guru',
        subject: 'Informatika',
        due_at: '2027-01-31T23:59',
      });
      assert.equal(createTask.status, 303);
      const task = db.prepare("SELECT * FROM tasks WHERE title = 'Tugas Siswa untuk Guru'").get();
      assert.ok(task);

      const studentSid = await login(base, '/login', studentA);
      await post(base, `/tasks/${task.id}/status`, studentSid, { status: 'done' });

      const teacherSid = await login(base, '/login/guru', {
        identifier: '1998000001',
        password: 'guru123',
      });

      const teacherTasks = await fetch(`${base}/tasks`, { headers: { Cookie: teacherSid } });
      assert.equal(teacherTasks.status, 200);
      assert.match(await teacherTasks.text(), /Tugas Siswa untuk Guru/);

      const recap = await fetch(`${base}/tasks/recap`, { headers: { Cookie: teacherSid } });
      assert.equal(recap.status, 200);
      const recapHtml = await recap.text();
      assert.match(recapHtml, /Tugas Siswa untuk Guru/);
      assert.match(recapHtml, /Siswa E2E A/);
      assert.match(recapHtml, /Siswa E2E C/);
      assert.match(recapHtml, /Selesai/);
      assert.match(recapHtml, /Belum/);
      assert.doesNotMatch(recapHtml, /name="(nilai|score|skor)"/i);

      const update = await post(
        base,
        `/tasks/${task.id}/edit`,
        teacherSid,
        {
          title: 'Tugas Siswa untuk Guru (Diperbarui)',
          subject: 'Biologi',
          due_at: '2027-02-15T23:59',
          description: 'Guru mengubah tugas siswa',
        }
      );
      assert.equal(update.status, 303);
      const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(task.id);
      assert.equal(updated.title, 'Tugas Siswa untuk Guru (Diperbarui)');
      assert.equal(updated.subject, 'Biologi');
      assert.equal(
        db.prepare('SELECT status FROM task_status WHERE task_id = ? AND user_id = ?').get(
          task.id,
          studentAUser.id
        ).status,
        'done'
      );

      const statusAttempt = await post(base, `/tasks/${task.id}/status`, teacherSid, {
        status: 'pending',
      });
      assert.equal(statusAttempt.status, 403);
      assert.equal(
        db.prepare('SELECT status FROM task_status WHERE task_id = ? AND user_id = ?').get(
          task.id,
          studentAUser.id
        ).status,
        'done'
      );

      const teacherTask = await post(base, '/tasks', teacherSid, {
        title: 'Tugas Guru',
        subject: 'Pengetahuan Kuantitatif',
        due_at: '2027-02-01T23:59',
      });
      assert.equal(teacherTask.status, 303);
      assert.equal(
        db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE title = 'Tugas Guru'").get().n,
        1
      );
    });
  } finally {
    cleanup();
  }
});

test('V4 notifications integrate with the test email sink', async () => {
  const { db, cleanup } = createTestDb();
  const emailSink = createMemoryEmailSink();

  try {
    seedDemo(db);
    registerStudent(db, studentA);
    registerStudent(db, studentC);

    await withServer(db, async (base) => {
      const sidA = await login(base, '/login', studentA);
      const sidC = await login(base, '/login', studentC);

      const createTask = await post(base, '/tasks', sidA, {
        title: 'Tugas Notifikasi E2E',
        subject: 'Informatika',
        due_at: '2027-01-31T23:59',
      });
      assert.equal(createTask.status, 303);
      const task = db.prepare("SELECT * FROM tasks WHERE title = 'Tugas Notifikasi E2E'").get();

      const notificationsC = await fetch(`${base}/notifications`, { headers: { Cookie: sidC } });
      assert.match(await notificationsC.text(), /Tugas Notifikasi E2E/);

      const comment = await post(base, `/tasks/${task.id}/comments`, sidC, {
        body: 'Komentar tugas E2E',
      });
      assert.equal(comment.status, 303);

      const notificationsA = await fetch(`${base}/notifications`, { headers: { Cookie: sidA } });
      assert.match(await notificationsA.text(), /Komentar tugas E2E/);

      await flushEmails();
      assert.ok(
        emailSink.messages.some(
          (message) =>
            message.type === 'task' && message.to === studentC.email
        )
      );
      assert.ok(
        emailSink.messages.some(
          (message) =>
            message.type === 'comment' &&
            message.to === studentA.email &&
            message.text.includes('Komentar tugas E2E')
        )
      );
    }, emailSink);
  } finally {
    cleanup();
  }
});

test('V4 reminders integrate with the test sink and an injected clock', async () => {
  const { db, cleanup } = createTestDb();
  const emailSink = createMemoryEmailSink();

  try {
    seedDemo(db);
    const student = user(db, registerStudent(db, studentA).userId);
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    const taskId = insertTask(db, {
      classId: student.class_id,
      createdBy: teacher.id,
      title: 'Tugas Pengingat E2E',
    });
    db.prepare('UPDATE tasks SET due_at = ?, created_at = ? WHERE id = ?').run(
      '2026-12-31T23:59',
      wibToUtcDb('2026-12-31 23:00:00'),
      taskId
    );

    const first = await runReminderTick({
      db,
      emailSink,
      now: new Date('2027-01-01T13:00:00+07:00'),
    });
    assert.equal(first.sent, 3);
    assert.deepEqual(
      emailSink.messages
        .filter((message) => message.type === 'reminder')
        .map((message) => message.bucket),
      ['h+1-1', 'h+1-2', 'h+1-3']
    );
    assert.ok(
      emailSink.messages.every(
        (message) => message.type === 'reminder' && message.to === studentA.email
      )
    );

    setTaskStatus(db, taskId, student.id, 'done');
    const afterDone = await runReminderTick({
      db,
      emailSink,
      now: new Date('2027-01-02T13:00:00+07:00'),
    });
    assert.equal(afterDone.sent, 0);
  } finally {
    cleanup();
  }
});

test('V5 authorization matrix, sessions, and CSRF protections', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    addClass(db, 'X DKV 1', 'Kelas X DKV 1');
    const a = user(db, registerStudent(db, studentA).userId);
    const b = user(db, registerStudent(db, studentB).userId);
    const teacherA = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    const admin = user(db, db.prepare("SELECT id FROM users WHERE username = 'admin'").get().id);
    const teacherBInfo = db
      .prepare(
        `INSERT INTO users (name, nis, email, password_hash, role, class_id)
         VALUES (?, ?, ?, ?, 'teacher', ?)`
      )
      .run('Guru Luar', '1998000002', 'guru-luar@example.com', hashPassword('guru123'), b.class_id);
    const teacherB = user(db, Number(teacherBInfo.lastInsertRowid));

    const taskA = insertTask(db, {
      classId: a.class_id,
      createdBy: teacherA.id,
      title: 'Tugas Izin A',
    });
    db.prepare(
      `INSERT INTO notes (owner_id, title, body, shared_to_forum, created_at, updated_at)
       VALUES (?, 'Catatan Izin A', 'Isi', 1, datetime('now'), datetime('now'))`
    ).run(a.id);
    const noteA = db.prepare("SELECT * FROM notes WHERE title = 'Catatan Izin A'").get();

    assert.match(a.password_hash, /^scrypt:/);
    assert.notEqual(a.password_hash, studentA.password);

    await withServer(db, async (base) => {
      const sidA = await login(base, '/login', studentA);
      const sidB = await login(base, '/login', studentB);
      const sidTeacherB = await login(base, '/login/guru', {
        identifier: '1998000002',
        password: 'guru123',
      });
      const sidAdmin = await login(base, '/login/admin', {
        identifier: 'admin',
        password: 'admin123',
      });

      const noSession = await fetch(`${base}/tasks`, { redirect: 'manual' });
      assert.equal(noSession.status, 303);
      assert.equal(noSession.headers.get('location'), '/login');

      assert.equal((await fetch(`${base}/tasks/${taskA}`, { headers: { Cookie: sidB } })).status, 404);
      assert.equal((await fetch(`${base}/notes/${noteA.id}`, { headers: { Cookie: sidB } })).status, 403);
      assert.equal(
        (
          await post(base, `/tasks/${taskA}/comments`, sidB, {
            body: 'Salah kelas',
          })
        ).status,
        403
      );
      assert.equal(
        (
          await post(base, `/notes/${noteA.id}/comments`, sidB, {
            body: 'Salah kelas',
          })
        ).status,
        403
      );
      assert.equal(
        (await fetch(`${base}/tasks/${taskA}/edit`, { headers: { Cookie: sidB } })).status,
        403
      );
      assert.equal((await post(base, `/tasks/${taskA}/delete`, sidB, {})).status, 403);
      assert.equal((await fetch(`${base}/notes/${noteA.id}/edit`, { headers: { Cookie: sidB } })).status, 403);
      assert.equal((await post(base, `/notes/${noteA.id}`, sidB, { title: 'Salah' })).status, 403);
      assert.equal((await post(base, `/notes/${noteA.id}/delete`, sidB, {})).status, 403);

      assert.equal((await fetch(`${base}/tasks/${taskA}`, { headers: { Cookie: sidTeacherB } })).status, 404);
      assert.equal((await fetch(`${base}/notes/${noteA.id}`, { headers: { Cookie: sidTeacherB } })).status, 403);
      assert.equal(
        (
          await post(base, `/tasks/${taskA}/comments`, sidTeacherB, {
            body: 'Salah kelas',
          })
        ).status,
        403
      );
      assert.equal(
        (await fetch(`${base}/tasks/${taskA}/edit`, { headers: { Cookie: sidTeacherB } })).status,
        403
      );
      assert.equal((await post(base, `/tasks/${taskA}/delete`, sidTeacherB, {})).status, 403);
      assert.equal((await fetch(`${base}/notes/${noteA.id}/edit`, { headers: { Cookie: sidTeacherB } })).status, 403);
      assert.equal((await post(base, `/notes/${noteA.id}`, sidTeacherB, { title: 'Salah' })).status, 403);
      assert.equal((await post(base, `/notes/${noteA.id}/delete`, sidTeacherB, {})).status, 403);

      assert.equal((await fetch(`${base}/tasks/${taskA}`, { headers: { Cookie: sidAdmin } })).status, 200);
      assert.equal((await fetch(`${base}/notes/${noteA.id}`, { headers: { Cookie: sidAdmin } })).status, 200);
      assert.equal(
        (
          await post(base, '/tasks', sidAdmin, {
            title: 'Tugas Admin',
            subject: 'Informatika',
            due_at: '2027-01-31T23:59',
          })
        ).status,
        403
      );
      assert.equal(
        (
          await post(base, '/notes', sidAdmin, {
            title: 'Catatan Admin',
            body: 'Salah',
            shared_to_forum: '1',
          })
        ).status,
        403
      );
      assert.equal((await fetch(`${base}/tasks/${taskA}/edit`, { headers: { Cookie: sidAdmin } })).status, 403);
      assert.equal((await post(base, `/tasks/${taskA}/edit`, sidAdmin, {
        title: 'Salah',
        subject: 'Informatika',
        due_at: '2027-01-31T23:59',
      })).status, 403);
      assert.equal((await post(base, `/tasks/${taskA}/delete`, sidAdmin, {})).status, 403);
      assert.equal((await fetch(`${base}/notes/${noteA.id}/edit`, { headers: { Cookie: sidAdmin } })).status, 403);
      assert.equal((await post(base, `/notes/${noteA.id}`, sidAdmin, { title: 'Salah' })).status, 403);
      assert.equal((await post(base, `/notes/${noteA.id}/delete`, sidAdmin, {})).status, 403);
      assert.equal(
        (
          await post(base, `/tasks/${taskA}/comments`, sidAdmin, {
            body: 'Komentar admin',
          })
        ).status,
        403
      );

      const taskCountBefore = db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n;
      const csrfBlocked = await fetch(`${base}/tasks`, {
        method: 'POST',
        headers: {
          Cookie: sidA,
          'content-type': 'application/x-www-form-urlencoded',
          Origin: 'http://evil.example',
        },
        body: formData({
          title: 'Tugas CSRF',
          subject: 'Informatika',
          due_at: '2027-01-31T23:59',
        }),
        redirect: 'manual',
      });
      assert.equal(csrfBlocked.status, 403);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, taskCountBefore);

      const csrfAllowed = await fetch(`${base}/tasks`, {
        method: 'POST',
        headers: {
          Cookie: sidA,
          'content-type': 'application/x-www-form-urlencoded',
          Origin: new URL(base).origin,
        },
        body: formData({
          title: 'Tugas CSRF Sah',
          subject: 'Informatika',
          due_at: '2027-01-31T23:59',
        }),
        redirect: 'manual',
      });
      assert.equal(csrfAllowed.status, 303);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, taskCountBefore + 1);
    });
  } finally {
    cleanup();
  }
});