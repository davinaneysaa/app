import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/app.js';
import { createTestDb } from './helpers.js';
import { seedDemo } from '../src/seed.js';
import { registerStudent } from '../src/registration.js';
import {
  createMemoryEmailSink,
} from '../src/notifications.js';

const studentA = {
  name: 'Siswa Forum A',
  nis: '12345/2025.301',
  email: 'forum-a@example.com',
  password: 'forum123',
  classCode: 'XI PPLG 1',
};

const studentB = {
  ...studentA,
  name: 'Siswa Forum B',
  nis: '12345/2025.302',
  email: 'forum-b@example.com',
};

const studentOutside = {
  ...studentA,
  name: 'Siswa Forum Luar',
  nis: '12345/2025.303',
  email: 'forum-outside@example.com',
  classCode: 'X DKV 1',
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

function addClass(db, code, name) {
  db.prepare('INSERT INTO classes (code, name) VALUES (?, ?)').run(code, name);
}

test('private notes are owner-only; shared notes open to the class', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const a = user(db, registerStudent(db, studentA).userId);
    const b = user(db, registerStudent(db, studentB).userId);
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    const admin = user(db, db.prepare("SELECT id FROM users WHERE username = 'admin'").get().id);

    await withServer(db, async (base, emailSink) => {
      const sidA = await login(base, '/login', {
        identifier: studentA.nis,
        password: studentA.password,
      });
      const sidB = await login(base, '/login', {
        identifier: studentB.nis,
        password: studentB.password,
      });
      const sidTeacher = await login(base, '/login/guru', {
        identifier: '1998000001',
        password: 'guru123',
      });
      const sidAdmin = await login(base, '/login/admin', {
        identifier: 'admin',
        password: 'admin123',
      });

      const create = await post(base, '/notes', sidA, {
        title: 'Catatan Privat',
        body: 'Isi privat',
      });
      assert.equal(create.status, 303);
      const note = db.prepare('SELECT * FROM notes').get();
      assert.equal(note.shared_to_forum, 0);

      const listA = await fetch(`${base}/notes`, { headers: { Cookie: sidA } });
      assert.match(await listA.text(), /Catatan Privat/);

      const listB = await fetch(`${base}/notes`, { headers: { Cookie: sidB } });
      assert.doesNotMatch(await listB.text(), /Catatan Privat/);

      const detailB = await fetch(`${base}/notes/${note.id}`, { headers: { Cookie: sidB } });
      assert.equal(detailB.status, 403);
      const detailTeacher = await fetch(`${base}/notes/${note.id}`, { headers: { Cookie: sidTeacher } });
      assert.equal(detailTeacher.status, 403);
      const detailAdmin = await fetch(`${base}/notes/${note.id}`, { headers: { Cookie: sidAdmin } });
      assert.equal(detailAdmin.status, 403);

      const editB = await fetch(`${base}/notes/${note.id}/edit`, { headers: { Cookie: sidB } });
      assert.equal(editB.status, 403);
      const deleteB = await post(base, `/notes/${note.id}/delete`, sidB, {});
      assert.equal(deleteB.status, 403);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM notes WHERE id = ?').get(note.id).n, 1);
    });
  } finally {
    cleanup();
  }
});

function user(db, id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

test('sharing a note opens it to the class and comments notify the owner', async () => {
  const { db, cleanup } = createTestDb();
  const emailSink = createMemoryEmailSink();

  try {
    seedDemo(db);
    registerStudent(db, studentA);
    registerStudent(db, studentB);

    await withServer(db, async (base, sink) => {
      const sidA = await login(base, '/login', {
        identifier: studentA.nis,
        password: studentA.password,
      });
      const sidB = await login(base, '/login', {
        identifier: studentB.nis,
        password: studentB.password,
      });

      const create = await post(base, '/notes', sidA, {
        title: 'Catatan Forum',
        body: 'Isi awal',
      });
      assert.equal(create.status, 303);
      const note = db.prepare('SELECT * FROM notes').get();
      assert.equal(note.shared_to_forum, 0);

      const update = await post(base, `/notes/${note.id}`, sidA, {
        title: 'Catatan Forum',
        body: 'Isi akhir',
        shared_to_forum: '1',
      });
      assert.equal(update.status, 303);
      assert.equal(db.prepare('SELECT shared_to_forum FROM notes WHERE id = ?').get(note.id).shared_to_forum, 1);

      const detailB = await fetch(`${base}/notes/${note.id}`, { headers: { Cookie: sidB } });
      assert.equal(detailB.status, 200);
      const detailHtml = await detailB.text();
      assert.match(detailHtml, /Catatan Forum/);
      assert.match(detailHtml, /Isi akhir/);

      const editB = await fetch(`${base}/notes/${note.id}/edit`, { headers: { Cookie: sidB } });
      assert.equal(editB.status, 403);
      const deleteB = await post(base, `/notes/${note.id}/delete`, sidB, {});
      assert.equal(deleteB.status, 403);

      const comment = await post(base, `/notes/${note.id}/comments`, sidB, {
        body: 'Ringkasan yang membantu',
      });
      assert.equal(comment.status, 303);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments WHERE target_type = ? AND target_id = ?').get('note', note.id).n, 1);

      const detailA = await fetch(`${base}/notes/${note.id}`, { headers: { Cookie: sidA } });
      assert.match(await detailA.text(), /Ringkasan yang membantu/);

      const notificationsA = await fetch(`${base}/notifications`, { headers: { Cookie: sidA } });
      assert.match(await notificationsA.text(), /Komentar/);
      assert.ok(sink.messages.some((message) => message.to === studentA.email));
      assert.equal(sink.messages.filter((message) => message.to === studentB.email).length, 1);
    });
  } finally {
    cleanup();
  }
});

test('teacher notes are shared automatically and only the teacher can edit or delete them', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    registerStudent(db, studentA);
    registerStudent(db, studentB);

    await withServer(db, async (base) => {
      const sidStudent = await login(base, '/login', {
        identifier: studentA.nis,
        password: studentA.password,
      });
      const sidTeacher = await login(base, '/login/guru', {
        identifier: '1998000001',
        password: 'guru123',
      });

      const create = await post(base, '/notes', sidTeacher, {
        title: 'Catatan Guru',
        body: 'Pengumuman kelas',
        shared_to_forum: '0',
      });
      assert.equal(create.status, 303);
      const note = db.prepare('SELECT * FROM notes').get();
      assert.equal(note.shared_to_forum, 1);
      assert.equal(note.owner_id, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);

      const detailStudent = await fetch(`${base}/notes/${note.id}`, { headers: { Cookie: sidStudent } });
      assert.equal(detailStudent.status, 200);
      assert.match(await detailStudent.text(), /Catatan guru/);

      const editStudent = await fetch(`${base}/notes/${note.id}/edit`, { headers: { Cookie: sidStudent } });
      assert.equal(editStudent.status, 403);
      const deleteStudent = await post(base, `/notes/${note.id}/delete`, sidStudent, {});
      assert.equal(deleteStudent.status, 403);

      const editTeacher = await fetch(`${base}/notes/${note.id}/edit`, { headers: { Cookie: sidTeacher } });
      assert.equal(editTeacher.status, 200);
      const deleteTeacher = await post(base, `/notes/${note.id}/delete`, sidTeacher, {});
      assert.equal(deleteTeacher.status, 303);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM notes WHERE id = ?').get(note.id).n, 0);
    });
  } finally {
    cleanup();
  }
});

test('admin can read shared notes and comment, but cannot write note content', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    registerStudent(db, studentA);

    await withServer(db, async (base) => {
      const sidStudent = await login(base, '/login', {
        identifier: studentA.nis,
        password: studentA.password,
      });
      const sidAdmin = await login(base, '/login/admin', {
        identifier: 'admin',
        password: 'admin123',
      });

      const create = await post(base, '/notes', sidStudent, {
        title: 'Catatan Admin Baca',
        body: 'Isi',
        shared_to_forum: '1',
      });
      assert.equal(create.status, 303);
      const note = db.prepare('SELECT * FROM notes').get();

      const list = await fetch(`${base}/notes`, { headers: { Cookie: sidAdmin } });
      assert.equal(list.status, 200);
      assert.match(await list.text(), /Catatan Admin Baca/);

      assert.equal((await fetch(`${base}/notes/new`, { headers: { Cookie: sidAdmin } })).status, 403);
      assert.equal((await post(base, '/notes', sidAdmin, { title: 'Salah', body: 'Salah' })).status, 403);
      assert.equal((await fetch(`${base}/notes/${note.id}/edit`, { headers: { Cookie: sidAdmin } })).status, 403);
      assert.equal((await post(base, `/notes/${note.id}`, sidAdmin, { title: 'Salah', body: 'Salah' })).status, 403);
      assert.equal((await post(base, `/notes/${note.id}/delete`, sidAdmin, {})).status, 403);

      const adminComment = await post(base, `/notes/${note.id}/comments`, sidAdmin, {
        body: 'Komentar admin',
      });
      assert.equal(adminComment.status, 303);
      assert.equal(
        db.prepare('SELECT COUNT(*) AS n FROM comments WHERE target_type = ? AND target_id = ?').get('note', note.id).n,
        1
      );
    });
  } finally {
    cleanup();
  }
});

test('task comments notify the author and outside class is blocked', async () => {
  const { db, cleanup } = createTestDb();
  const emailSink = createMemoryEmailSink();

  try {
    seedDemo(db);
    addClass(db, 'X DKV 1', 'Kelas X DKV 1');
    registerStudent(db, studentA);
    registerStudent(db, studentB);
    registerStudent(db, {
      ...studentOutside,
      classCode: 'X DKV 1',
    });

    await withServer(db, async (base, sink) => {
      const sidA = await login(base, '/login', {
        identifier: studentA.nis,
        password: studentA.password,
      });
      const sidB = await login(base, '/login', {
        identifier: studentB.nis,
        password: studentB.password,
      });
      const sidOutside = await login(base, '/login', {
        identifier: studentOutside.nis,
        password: studentOutside.password,
      });
      const sidAdmin = await login(base, '/login/admin', {
        identifier: 'admin',
        password: 'admin123',
      });

      const createTask = await post(base, '/tasks', sidA, {
        title: 'Tugas Komentar HTTP',
        subject: 'Informatika',
        due_at: '2026-12-31T23:59',
        description: 'Latihan',
      });
      assert.equal(createTask.status, 303);
      const task = db.prepare('SELECT * FROM tasks').get();

      const notificationsB = await fetch(`${base}/notifications`, { headers: { Cookie: sidB } });
      assert.match(await notificationsB.text(), /Tugas baru/);
      assert.equal(sink.messages.filter((message) => message.to === studentB.email).length, 1);

      const detailB = await fetch(`${base}/tasks/${task.id}`, { headers: { Cookie: sidB } });
      assert.equal(detailB.status, 200);
      const detailHtml = await detailB.text();
      assert.match(detailHtml, /Tugas Komentar HTTP/);

      const comment = await post(base, `/tasks/${task.id}/comments`, sidB, {
        body: 'Saya sudah baca tugasnya',
      });
      assert.equal(comment.status, 303);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments WHERE target_type = ? AND target_id = ?').get('task', task.id).n, 1);

      const detailA = await fetch(`${base}/tasks/${task.id}`, { headers: { Cookie: sidA } });
      assert.match(await detailA.text(), /Saya sudah baca tugasnya/);

      const notificationsA = await fetch(`${base}/notifications`, { headers: { Cookie: sidA } });
      assert.match(await notificationsA.text(), /Komentar/);
      assert.ok(sink.messages.some((message) => message.to === studentA.email));

      const outsideDetail = await fetch(`${base}/tasks/${task.id}`, { headers: { Cookie: sidOutside } });
      assert.equal(outsideDetail.status, 404);
      const outsideComment = await post(base, `/tasks/${task.id}/comments`, sidOutside, {
        body: 'Salah kelas',
      });
      assert.equal(outsideComment.status, 403);

      const adminDetail = await fetch(`${base}/tasks/${task.id}`, { headers: { Cookie: sidAdmin } });
      assert.equal(adminDetail.status, 200);
      const adminComment = await post(base, `/tasks/${task.id}/comments`, sidAdmin, {
        body: 'Komentar admin',
      });
      assert.equal(adminComment.status, 403);
    });
  } finally {
    cleanup();
  }
});

test('new shared notes notify the class, private notes do not', async () => {
  const { db, cleanup } = createTestDb();
  const emailSink = createMemoryEmailSink();

  try {
    seedDemo(db);
    addClass(db, 'X DKV 1', 'Kelas X DKV 1');
    registerStudent(db, studentA);
    registerStudent(db, studentB);
    registerStudent(db, { ...studentOutside, classCode: 'X DKV 1' });

    await withServer(db, async (base, sink) => {
      const sidA = await login(base, '/login', {
        identifier: studentA.nis,
        password: studentA.password,
      });
      const sidB = await login(base, '/login', {
        identifier: studentB.nis,
        password: studentB.password,
      });
      const sidOutside = await login(base, '/login', {
        identifier: studentOutside.nis,
        password: studentOutside.password,
      });

      const shared = await post(base, '/notes', sidA, {
        title: 'Catatan Baru',
        body: 'Isi bagikan',
        shared_to_forum: '1',
      });
      assert.equal(shared.status, 303);

      const notificationsB = await fetch(`${base}/notifications`, { headers: { Cookie: sidB } });
      assert.match(await notificationsB.text(), /Catatan baru/);
      const notificationsOutside = await fetch(`${base}/notifications`, {
        headers: { Cookie: sidOutside },
      });
      assert.doesNotMatch(await notificationsOutside.text(), /Catatan Baru/);

      const beforePrivate = sink.messages.filter((message) => message.to === studentB.email).length;
      const privateCreate = await post(base, '/notes', sidA, {
        title: 'Catatan Privat Baru',
        body: 'Isi privat',
      });
      assert.equal(privateCreate.status, 303);
      const afterPrivate = sink.messages.filter((message) => message.to === studentB.email).length;
      assert.equal(afterPrivate, beforePrivate);
    });
  } finally {
    cleanup();
  }
});