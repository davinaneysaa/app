import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/app.js';
import { createTestDb } from './helpers.js';
import { seedDemo } from '../src/seed.js';
import { registerStudent } from '../src/registration.js';

const studentA = {
  name: 'Siswa Admin A',
  nis: '12345/2025.501',
  email: 'admin-a@example.com',
  password: 'siswa123',
  classCode: 'XI PPLG 1',
};

const studentB = {
  ...studentA,
  name: 'Siswa Admin B',
  nis: '12345/2025.502',
  email: 'admin-b@example.com',
  classCode: 'X DKV 1',
};

const studentC = {
  ...studentA,
  name: 'Siswa Admin C',
  nis: '12345/2025.503',
  email: 'admin-c@example.com',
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

function user(db, id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

function userByEmail(db, email) {
  return db.prepare('SELECT * FROM users WHERE email = ?').get(email);
}

function addClass(db, code, name) {
  db.prepare('INSERT INTO classes (code, name) VALUES (?, ?)').run(code, name);
}

function insertTask(db, { classId, createdBy, title = 'Tugas Admin' }) {
  const info = db
    .prepare(
      `INSERT INTO tasks (class_id, title, description, subject, due_at, created_by, created_at, updated_at)
       VALUES (?, ?, '', 'Informatika', '2026-12-31T23:59', ?, datetime('now'), datetime('now'))`
    )
    .run(classId, title, createdBy);
  return Number(info.lastInsertRowid);
}

test('admin dashboard shows all accounts and class forums, and is admin-only', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    addClass(db, 'X DKV 1', 'Kelas X DKV 1');
    const studentRow = user(db, registerStudent(db, studentA).userId);
    registerStudent(db, studentB);
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    const taskId = insertTask(db, {
      classId: studentRow.class_id,
      createdBy: teacher.id,
      title: 'Tugas Forum Admin',
    });
    db.prepare(
      `INSERT INTO notes (owner_id, title, body, shared_to_forum, created_at, updated_at)
       VALUES (?, 'Catatan Forum Admin', 'Isi', 1, datetime('now'), datetime('now'))`
    ).run(studentRow.id);

    await withServer(db, async (base) => {
      const adminSid = await login(base, '/login/admin', {
        identifier: 'admin',
        password: 'admin123',
      });
      const dashboard = await fetch(`${base}/admin`, { headers: { Cookie: adminSid } });
      assert.equal(dashboard.status, 200);
      const html = await dashboard.text();
      assert.match(html, /Semua akun/);
      assert.match(html, /Siswa Admin A/);
      assert.match(html, /Siswa Admin B/);
      assert.match(html, /Tugas Forum Admin/);
      assert.match(html, /Catatan Forum Admin/);
      assert.match(html, /XI PPLG 1/);

      const studentSid = await login(base, '/login', {
        identifier: studentA.nis,
        password: studentA.password,
      });
      assert.equal((await fetch(`${base}/admin`, { headers: { Cookie: studentSid } })).status, 403);
      assert.equal(
        (await fetch(`${base}/admin/students`, { headers: { Cookie: studentSid } })).status,
        403
      );

      const teacherSid = await login(base, '/login/guru', {
        identifier: '1998000001',
        password: 'guru123',
      });
      assert.equal((await fetch(`${base}/admin`, { headers: { Cookie: teacherSid } })).status, 403);
      assert.equal(
        (await fetch(`${base}/admin/teachers`, { headers: { Cookie: teacherSid } })).status,
        403
      );
    });
  } finally {
    cleanup();
  }
});

test('admin can create, edit, deactivate, reactivate, and delete students', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    addClass(db, 'X DKV 1', 'Kelas X DKV 1');

    await withServer(db, async (base) => {
      const adminSid = await login(base, '/login/admin', {
        identifier: 'admin',
        password: 'admin123',
      });

      const created = await post(base, '/admin/students', adminSid, {
        name: 'Siswa Baru',
        nis: '12345/2025.601',
        email: 'baru@example.com',
        password: 'baru123',
        classCode: 'X DKV 1',
      });
      assert.equal(created.status, 303);
      const student = userByEmail(db, 'baru@example.com');
      assert.equal(student.role, 'student');
      assert.equal(student.is_active, 1);
      assert.notEqual(student.password_hash, 'baru123');
      assert.match(student.password_hash, /^scrypt:/);

      const studentSid = await login(base, '/login', {
        identifier: student.nis,
        password: 'baru123',
      });

      const updated = await post(base, `/admin/students/${student.id}`, adminSid, {
        name: 'Siswa Baru Diperbarui',
        nis: student.nis,
        email: 'baru-edit@example.com',
        password: '',
        classCode: 'XI PPLG 1',
      });
      assert.equal(updated.status, 303);
      const updatedStudent = userByEmail(db, 'baru-edit@example.com');
      assert.equal(updatedStudent.name, 'Siswa Baru Diperbarui');
      assert.equal(updatedStudent.class_id, db.prepare("SELECT id FROM classes WHERE code = 'XI PPLG 1'").get().id);
      assert.equal(updatedStudent.password_hash, student.password_hash);

      const deactivated = await post(base, `/admin/students/${student.id}/toggle`, adminSid, {});
      assert.equal(deactivated.status, 303);
      assert.equal(userByEmail(db, 'baru-edit@example.com').is_active, 0);
      const afterDeactivate = await fetch(`${base}/tasks`, {
        headers: { Cookie: studentSid },
        redirect: 'manual',
      });
      assert.equal(afterDeactivate.status, 303);
      assert.equal(afterDeactivate.headers.get('location'), '/login');
      assert.equal(
        (
          await fetch(`${base}/login`, {
            method: 'POST',
            body: formData({ identifier: student.nis, password: 'baru123' }),
            redirect: 'manual',
          })
        ).status,
        400
      );

      const reactivated = await post(base, `/admin/students/${student.id}/toggle`, adminSid, {});
      assert.equal(reactivated.status, 303);
      assert.equal(userByEmail(db, 'baru-edit@example.com').is_active, 1);
      assert.equal(
        (
          await fetch(`${base}/login`, {
            method: 'POST',
            body: formData({ identifier: student.nis, password: 'baru123' }),
            redirect: 'manual',
          })
        ).status,
        303
      );
    });
  } finally {
    cleanup();
  }
});

test('admin delete is blocked when related data exists and admin accounts are protected', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    addClass(db, 'X DKV 1', 'Kelas X DKV 1');

    await withServer(db, async (base) => {
      const adminSid = await login(base, '/login/admin', {
        identifier: 'admin',
        password: 'admin123',
      });
      const admin = user(db, db.prepare("SELECT id FROM users WHERE username = 'admin'").get().id);

      const emptyCreated = await post(base, '/admin/students', adminSid, {
        name: 'Siswa Bersih',
        nis: '12345/2025.611',
        email: 'bersih@example.com',
        password: 'bersih123',
        classCode: 'X DKV 1',
      });
      assert.equal(emptyCreated.status, 303);
      const emptyStudent = userByEmail(db, 'bersih@example.com');
      const deleted = await post(base, `/admin/students/${emptyStudent.id}/delete`, adminSid, {});
      assert.equal(deleted.status, 303);
      assert.equal(userByEmail(db, 'bersih@example.com'), undefined);

      const dataStudent = user(db, registerStudent(db, studentC).userId);
      const studentSid = await login(base, '/login', {
        identifier: studentC.nis,
        password: studentC.password,
      });
      await post(base, '/notes', studentSid, {
        title: 'Catatan Tidak Bisa Dihapus',
        body: 'Ada catatan',
        shared_to_forum: '1',
      });
      const blocked = await post(base, `/admin/students/${dataStudent.id}/delete`, adminSid, {});
      assert.equal(blocked.status, 409);
      assert.match(await blocked.text(), /masih memiliki tugas, catatan, atau komentar/);
      assert.equal(user(db, dataStudent.id) !== undefined, true);

      const adminToggle = await post(base, `/admin/students/${admin.id}/toggle`, adminSid, {});
      assert.equal(adminToggle.status, 403);
      const adminDelete = await post(base, `/admin/students/${admin.id}/delete`, adminSid, {});
      assert.equal(adminDelete.status, 403);
      assert.equal(user(db, admin.id).is_active, 1);
    });
  } finally {
    cleanup();
  }
});

test('admin can manage classes and teacher assignments', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);

    await withServer(db, async (base) => {
      const adminSid = await login(base, '/login/admin', {
        identifier: 'admin',
        password: 'admin123',
      });

      const classCreated = await post(base, '/admin/classes', adminSid, {
        code: 'X RPL 1',
        name: 'Kelas X RPL 1',
      });
      assert.equal(classCreated.status, 303);
      const classRow = db.prepare("SELECT * FROM classes WHERE code = 'X RPL 1'").get();
      assert.ok(classRow);

      const duplicateClass = await post(base, '/admin/classes', adminSid, {
        code: 'X RPL 1',
        name: 'Duplikat',
      });
      assert.equal(duplicateClass.status, 400);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM classes WHERE code = ?').get('X RPL 1').n, 1);

      const teacherCreated = await post(base, '/admin/teachers', adminSid, {
        name: 'Guru Baru',
        nis: '1998000002',
        email: 'guru-baru@example.com',
        password: 'guru123',
        classCode: 'X RPL 1',
      });
      assert.equal(teacherCreated.status, 303);
      const teacher = user(db, db.prepare("SELECT id FROM users WHERE email = 'guru-baru@example.com'").get().id);
      assert.equal(teacher.role, 'teacher');
      assert.equal(teacher.class_id, classRow.id);
      assert.equal(
        (
          await fetch(`${base}/login/guru`, {
            method: 'POST',
            body: formData({ identifier: '1998000002', password: 'guru123' }),
            redirect: 'manual',
          })
        ).status,
        303
      );

      const classUpdated = await post(base, `/admin/classes/${classRow.id}`, adminSid, {
        code: 'X RPL 2',
        name: 'Kelas X RPL 2',
      });
      assert.equal(classUpdated.status, 303);
      assert.equal(db.prepare('SELECT code FROM classes WHERE id = ?').get(classRow.id).code, 'X RPL 2');

      const teacherUpdated = await post(base, `/admin/teachers/${teacher.id}`, adminSid, {
        name: 'Guru Baru Diperbarui',
        nis: '1998000002',
        email: 'guru-baru-edit@example.com',
        password: '',
        classCode: 'XI PPLG 1',
      });
      assert.equal(teacherUpdated.status, 303);
      const updatedTeacher = user(db, teacher.id);
      assert.equal(updatedTeacher.name, 'Guru Baru Diperbarui');
      assert.equal(updatedTeacher.email, 'guru-baru-edit@example.com');
      assert.equal(
        updatedTeacher.class_id,
        db.prepare("SELECT id FROM classes WHERE code = 'XI PPLG 1'").get().id
      );
      assert.equal(updatedTeacher.password_hash, teacher.password_hash);

      const deactivated = await post(base, `/admin/teachers/${teacher.id}/toggle`, adminSid, {});
      assert.equal(deactivated.status, 303);
      assert.equal(user(db, teacher.id).is_active, 0);
      assert.equal(
        (
          await fetch(`${base}/login/guru`, {
            method: 'POST',
            body: formData({ identifier: '1998000002', password: 'guru123' }),
            redirect: 'manual',
          })
        ).status,
        400
      );

      const activated = await post(base, `/admin/teachers/${teacher.id}/toggle`, adminSid, {});
      assert.equal(activated.status, 303);
      assert.equal(user(db, teacher.id).is_active, 1);

      const deleted = await post(base, `/admin/teachers/${teacher.id}/delete`, adminSid, {});
      assert.equal(deleted.status, 303);
      assert.equal(user(db, teacher.id), undefined);
    });
  } finally {
    cleanup();
  }
});

test('admin can read shared forum but cannot create, edit, or delete posts', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    addClass(db, 'X DKV 1', 'Kelas X DKV 1');
    registerStudent(db, studentA);

    await withServer(db, async (base) => {
      const studentSid = await login(base, '/login', {
        identifier: studentA.nis,
        password: studentA.password,
      });
      const taskResponse = await post(base, '/tasks', studentSid, {
        title: 'Tugas Admin Baca',
        subject: 'Informatika',
        due_at: '2026-12-31T23:59',
      });
      assert.equal(taskResponse.status, 303);
      const task = db.prepare("SELECT * FROM tasks WHERE title = 'Tugas Admin Baca'").get();
      const noteResponse = await post(base, '/notes', studentSid, {
        title: 'Catatan Admin Baca',
        body: 'Isi',
        shared_to_forum: '1',
      });
      assert.equal(noteResponse.status, 303);
      const note = db.prepare("SELECT * FROM notes WHERE title = 'Catatan Admin Baca'").get();

      const adminSid = await login(base, '/login/admin', {
        identifier: 'admin',
        password: 'admin123',
      });
      assert.equal((await fetch(`${base}/tasks/${task.id}`, { headers: { Cookie: adminSid } })).status, 200);
      assert.equal((await fetch(`${base}/notes/${note.id}`, { headers: { Cookie: adminSid } })).status, 200);

      assert.equal((await post(base, '/tasks', adminSid, {
        title: 'Tugas Admin',
        subject: 'Informatika',
        due_at: '2026-12-31T23:59',
      })).status, 403);
      assert.equal((await post(base, '/notes', adminSid, {
        title: 'Catatan Admin',
        body: 'Salah',
        shared_to_forum: '1',
      })).status, 403);
      assert.equal((await fetch(`${base}/tasks/${task.id}/edit`, { headers: { Cookie: adminSid } })).status, 403);
      assert.equal((await post(base, `/tasks/${task.id}/edit`, adminSid, {
        title: 'Salah',
        subject: 'Informatika',
        due_at: '2026-12-31T23:59',
      })).status, 403);
      assert.equal((await post(base, `/tasks/${task.id}/delete`, adminSid, {})).status, 403);
      assert.equal((await fetch(`${base}/notes/${note.id}/edit`, { headers: { Cookie: adminSid } })).status, 403);
      assert.equal((await post(base, `/notes/${note.id}`, adminSid, {
        title: 'Salah',
        body: 'Salah',
      })).status, 403);
      assert.equal((await post(base, `/notes/${note.id}/delete`, adminSid, {})).status, 403);

      assert.equal(db.prepare('SELECT title FROM tasks WHERE id = ?').get(task.id).title, 'Tugas Admin Baca');
      assert.equal(db.prepare('SELECT title FROM notes WHERE id = ?').get(note.id).title, 'Catatan Admin Baca');
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 1);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n, 1);
    });
  } finally {
    cleanup();
  }
});

test('admin account validation rejects duplicates and invalid data', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    addClass(db, 'X DKV 1', 'Kelas X DKV 1');
    registerStudent(db, studentA);

    await withServer(db, async (base) => {
      const adminSid = await login(base, '/login/admin', {
        identifier: 'admin',
        password: 'admin123',
      });

      const duplicateNis = await post(base, '/admin/students', adminSid, {
        name: 'Duplikat NIS',
        nis: studentA.nis,
        email: 'duplikat-nis@example.com',
        password: 'password123',
        classCode: 'XI PPLG 1',
      });
      assert.equal(duplicateNis.status, 400);
      assert.match(await duplicateNis.text(), /NIS\/NIP sudah terdaftar/);

      const duplicateEmail = await post(base, '/admin/students', adminSid, {
        name: 'Duplikat Email',
        nis: '12345/2025.701',
        email: studentA.email,
        password: 'password123',
        classCode: 'XI PPLG 1',
      });
      assert.equal(duplicateEmail.status, 400);
      assert.match(await duplicateEmail.text(), /Email telah digunakan/);

      const invalidClass = await post(base, '/admin/students', adminSid, {
        name: 'Kelas Salah',
        nis: '12345/2025.702',
        email: 'kelas-salah@example.com',
        password: 'password123',
        classCode: 'TIDAK ADA',
      });
      assert.equal(invalidClass.status, 400);
      assert.match(await invalidClass.text(), /Masukkan kode yang benar/);

      const shortPassword = await post(base, '/admin/students', adminSid, {
        name: 'Password Pendek',
        nis: '12345/2025.703',
        email: 'pendek@example.com',
        password: '123',
        classCode: 'XI PPLG 1',
      });
      assert.equal(shortPassword.status, 400);
      assert.match(await shortPassword.text(), /Password minimal 6 karakter/);

      const duplicateTeacher = await post(base, '/admin/teachers', adminSid, {
        name: 'Guru Duplikat',
        nis: '1998000001',
        email: 'guru-duplikat@example.com',
        password: 'guru123',
        classCode: 'XI PPLG 1',
      });
      assert.equal(duplicateTeacher.status, 400);
      assert.match(await duplicateTeacher.text(), /NIS\/NIP sudah terdaftar/);

      const duplicateClass = await post(base, '/admin/classes', adminSid, {
        code: 'XI PPLG 1',
        name: 'Kelas Duplikat',
      });
      assert.equal(duplicateClass.status, 400);
      assert.match(await duplicateClass.text(), /Kode kelas sudah digunakan/);

      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users WHERE email = ?').get('duplikat-nis@example.com').n, 0);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users WHERE email = ?').get('kelas-salah@example.com').n, 0);
    });
  } finally {
    cleanup();
  }
});