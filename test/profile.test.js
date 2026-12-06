import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/app.js';
import { createTestDb } from './helpers.js';
import { seedDemo } from '../src/seed.js';
import { registerStudent } from '../src/registration.js';
import { verifyPassword } from '../src/password.js';

const profileStudent = {
  name: 'Siswa Profil',
  nis: '12345/1111.222',
  email: 'profil@example.com',
  password: 'lama123',
  classCode: 'XI PPLG 1',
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

async function login(base, identifier, password, path = '/login') {
  return fetch(`${base}${path}`, {
    method: 'POST',
    body: formData({ identifier, password }),
    redirect: 'manual',
  });
}

test('GET /profile redirects to login without a session', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    await withServer(db, async (base) => {
      const response = await fetch(`${base}/profile`, { redirect: 'manual' });
      assert.equal(response.status, 303);
      assert.equal(response.headers.get('location'), '/login');
    });
  } finally {
    cleanup();
  }
});

test('POST /profile updates student name, email, and password', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    assert.equal(registerStudent(db, profileStudent).ok, true);

    await withServer(db, async (base) => {
      const loginResponse = await login(base, profileStudent.nis, profileStudent.password);
      assert.equal(loginResponse.status, 303);
      const sid = sidFrom(loginResponse);

      const page = await fetch(`${base}/profile`, { headers: { Cookie: sid } });
      assert.equal(page.status, 200);
      const html = await page.text();
      assert.match(html, /Siswa Profil/);
      assert.match(html, /12345\/1111\.222/);

      const update = await fetch(`${base}/profile`, {
        method: 'POST',
        headers: { Cookie: sid },
        body: formData({
          name: 'Siswa Profil Baru',
          identifier: profileStudent.nis,
          email: 'baru-profil@example.com',
          classCode: 'XI PPLG 1',
          password: 'baru123',
        }),
        redirect: 'manual',
      });

      assert.equal(update.status, 303);
      assert.equal(update.headers.get('location'), '/profile?success=1');

      const user = db.prepare('SELECT * FROM users WHERE nis = ?').get(profileStudent.nis);
      assert.equal(user.name, 'Siswa Profil Baru');
      assert.equal(user.email, 'baru-profil@example.com');
      assert.equal(user.password_hash === 'baru123', false);
      assert.equal(verifyPassword('baru123', user.password_hash), true);
      assert.equal(verifyPassword('lama123', user.password_hash), false);

      const successPage = await fetch(`${base}/profile?success=1`, {
        headers: { Cookie: sid },
      });
      assert.match(await successPage.text(), /Profil berhasil diperbarui/);

      const oldLogin = await login(base, profileStudent.nis, 'lama123');
      assert.equal(oldLogin.status, 400);

      const newLogin = await login(base, profileStudent.nis, 'baru123');
      assert.equal(newLogin.status, 303);
    });
  } finally {
    cleanup();
  }
});

test('POST /profile rejects duplicate email and invalid class code', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    assert.equal(registerStudent(db, profileStudent).ok, true);
    assert.equal(
      registerStudent(db, {
        ...profileStudent,
        nis: '12345/3333.444',
        email: 'lain@example.com',
        password: 'lain123',
      }).ok,
      true
    );

    await withServer(db, async (base) => {
      const loginResponse = await login(base, profileStudent.nis, profileStudent.password);
      const sid = sidFrom(loginResponse);

      const duplicateEmail = await fetch(`${base}/profile`, {
        method: 'POST',
        headers: { Cookie: sid },
        body: formData({
          name: 'Siswa Profil',
          identifier: profileStudent.nis,
          email: 'lain@example.com',
          classCode: 'XI PPLG 1',
        }),
      });
      assert.equal(duplicateEmail.status, 400);
      assert.match(await duplicateEmail.text(), /Email telah digunakan/);

      const invalidClass = await fetch(`${base}/profile`, {
        method: 'POST',
        headers: { Cookie: sid },
        body: formData({
          name: 'Siswa Profil',
          identifier: profileStudent.nis,
          email: 'profil@example.com',
          classCode: 'X DKV 1',
        }),
      });
      assert.equal(invalidClass.status, 400);
      assert.match(await invalidClass.text(), /Masukkan kode yang benar\./);
    });
  } finally {
    cleanup();
  }
});

test('admin can open and update the profile form', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);

    await withServer(db, async (base) => {
      const loginResponse = await login(base, 'admin', 'admin123', '/login/admin');
      assert.equal(loginResponse.status, 303);
      const sid = sidFrom(loginResponse);

      const page = await fetch(`${base}/profile`, { headers: { Cookie: sid } });
      assert.equal(page.status, 200);
      assert.match(await page.text(), /Username/);

      const update = await fetch(`${base}/profile`, {
        method: 'POST',
        headers: { Cookie: sid },
        body: formData({
          name: 'Administrator Demo',
          username: 'admin',
        }),
        redirect: 'manual',
      });
      assert.equal(update.status, 303);

      const admin = db.prepare('SELECT * FROM users WHERE username = ?').get('admin');
      assert.equal(admin.name, 'Administrator Demo');
    });
  } finally {
    cleanup();
  }
});
