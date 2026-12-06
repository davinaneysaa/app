import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/app.js';
import { createTestDb } from './helpers.js';
import { seedDemo } from '../src/seed.js';
import { registerStudent } from '../src/registration.js';

const studentInput = {
  name: 'Siswa Login',
  nis: '12345/1234.123',
  email: 'siswa-login@example.com',
  password: 'rahasia123',
  classCode: 'XI PPLG 1',
};

const teacherNip = '1998000001';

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
  assert.match(sidCookie, /HttpOnly/i);
  assert.match(sidCookie, /SameSite=Lax/i);
  return sidCookie.split(';')[0];
}

test('GET /login shows the student login form', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    await withServer(db, async (base) => {
      const response = await fetch(`${base}/login`);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.match(html, /Masuk sebagai siswa/);
      assert.match(html, /name="identifier"/);
      assert.match(html, /name="password"/);
    });
  } finally {
    cleanup();
  }
});

test('POST /login creates a session and /dashboard is protected', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const registered = registerStudent(db, studentInput);
    assert.equal(registered.ok, true);

    await withServer(db, async (base) => {
      const response = await fetch(`${base}/login`, {
        method: 'POST',
        body: formData({ identifier: studentInput.nis, password: studentInput.password }),
        redirect: 'manual',
      });

      assert.equal(response.status, 303);
      assert.equal(response.headers.get('location'), '/dashboard');
      const sid = sidFrom(response);

      const dashboard = await fetch(`${base}/dashboard`, {
        headers: { Cookie: sid },
      });
      assert.equal(dashboard.status, 200);
      const html = await dashboard.text();
      assert.match(html, /Siswa Login/);
      assert.match(html, /Kelas XI PPLG 1/);
    });
  } finally {
    cleanup();
  }
});

test('wrong password is rejected without creating a session', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    registerStudent(db, studentInput);

    await withServer(db, async (base) => {
      const response = await fetch(`${base}/login`, {
        method: 'POST',
        body: formData({ identifier: studentInput.nis, password: 'salah' }),
      });

      assert.equal(response.status, 400);
      assert.match(await response.text(), /NIS atau password salah/);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 0);
    });
  } finally {
    cleanup();
  }
});

test('logout destroys the session and protects /dashboard afterwards', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    registerStudent(db, studentInput);

    await withServer(db, async (base) => {
      const login = await fetch(`${base}/login`, {
        method: 'POST',
        body: formData({ identifier: studentInput.nis, password: studentInput.password }),
        redirect: 'manual',
      });
      const sid = sidFrom(login);

      const logout = await fetch(`${base}/logout`, {
        method: 'POST',
        headers: { Cookie: sid },
        redirect: 'manual',
      });
      assert.equal(logout.status, 303);
      assert.equal(logout.headers.get('location'), '/login');

      const dashboard = await fetch(`${base}/dashboard`, {
        headers: { Cookie: sid },
        redirect: 'manual',
      });
      assert.equal(dashboard.status, 303);
      assert.equal(dashboard.headers.get('location'), '/login');
    });
  } finally {
    cleanup();
  }
});

test('admin login and admin protection work separately from students', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    registerStudent(db, studentInput);

    await withServer(db, async (base) => {
      const adminLogin = await fetch(`${base}/login/admin`, {
        method: 'POST',
        body: formData({ identifier: 'admin', password: 'admin123' }),
        redirect: 'manual',
      });
      assert.equal(adminLogin.status, 303);
      assert.equal(adminLogin.headers.get('location'), '/admin');
      const adminSid = sidFrom(adminLogin);

      const adminPage = await fetch(`${base}/admin`, { headers: { Cookie: adminSid } });
      assert.equal(adminPage.status, 200);
      assert.match(await adminPage.text(), /Administrator/);

      const studentLogin = await fetch(`${base}/login`, {
        method: 'POST',
        body: formData({ identifier: studentInput.nis, password: studentInput.password }),
        redirect: 'manual',
      });
      const studentSid = sidFrom(studentLogin);
      const forbidden = await fetch(`${base}/admin`, { headers: { Cookie: studentSid } });
      assert.equal(forbidden.status, 403);
    });
  } finally {
    cleanup();
  }
});

test('expired sessions are ignored', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    registerStudent(db, studentInput);

    await withServer(db, async (base) => {
      const login = await fetch(`${base}/login`, {
        method: 'POST',
        body: formData({ identifier: studentInput.nis, password: studentInput.password }),
        redirect: 'manual',
      });
      const sid = sidFrom(login);

      db.prepare("UPDATE sessions SET expires_at = '2020-01-01T00:00:00.000Z'").run();

      const dashboard = await fetch(`${base}/dashboard`, {
        headers: { Cookie: sid },
        redirect: 'manual',
      });
      assert.equal(dashboard.status, 303);
      assert.equal(dashboard.headers.get('location'), '/login');
    });
  } finally {
    cleanup();
  }
});

test('GET /login/guru shows the teacher login form', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    await withServer(db, async (base) => {
      const response = await fetch(`${base}/login/guru`);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.match(html, /Masuk sebagai guru/);
      assert.match(html, />NIP</);
    });
  } finally {
    cleanup();
  }
});

test('POST /login/guru logs in with NIP and password', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);

    await withServer(db, async (base) => {
      const login = await fetch(`${base}/login/guru`, {
        method: 'POST',
        body: formData({ identifier: teacherNip, password: 'guru123' }),
        redirect: 'manual',
      });

      assert.equal(login.status, 303);
      assert.equal(login.headers.get('location'), '/dashboard');
      const sid = sidFrom(login);

      const dashboard = await fetch(`${base}/dashboard`, { headers: { Cookie: sid } });
      assert.equal(dashboard.status, 200);
      const html = await dashboard.text();
      assert.match(html, /Guru Wali/);
      assert.match(html, /Guru wali/);
    });
  } finally {
    cleanup();
  }
});
