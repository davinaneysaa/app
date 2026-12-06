import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/app.js';
import { createTestDb } from './helpers.js';
import { seedDemo } from '../src/seed.js';

const validForm = {
  name: 'Siswa HTTP',
  nis: '12345/1234.123',
  email: 'http@example.com',
  password: 'rahasia123',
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

test('GET /register shows the registration form', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    await withServer(db, async (base) => {
      const response = await fetch(`${base}/register`);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.match(html, /Daftar siswa/);
      assert.match(html, /name="nis"/);
      assert.match(html, /name="classCode"/);
    });
  } finally {
    cleanup();
  }
});

test('POST /register creates a student and rejects duplicate NIS/email over HTTP', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    await withServer(db, async (base) => {
      const success = await fetch(`${base}/register`, {
        method: 'POST',
        body: formData(validForm),
        redirect: 'manual',
      });

      assert.equal(success.status, 303);
      assert.equal(success.headers.get('location'), '/register?success=1');

      const duplicateNis = await fetch(`${base}/register`, {
        method: 'POST',
        body: formData({ ...validForm, email: 'beda@example.com' }),
      });

      assert.equal(duplicateNis.status, 400);
      assert.match(await duplicateNis.text(), /gunakan NIS anda/i);

      const duplicateEmail = await fetch(`${base}/register`, {
        method: 'POST',
        body: formData({ ...validForm, nis: '12345/9999.999' }),
      });

      assert.equal(duplicateEmail.status, 400);
      assert.match(await duplicateEmail.text(), /email telah digunakan/i);
    });
  } finally {
    cleanup();
  }
});

test('POST /register rejects an invalid class code over HTTP', async () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    await withServer(db, async (base) => {
      const response = await fetch(`${base}/register`, {
        method: 'POST',
        body: formData({ ...validForm, nis: '12345/9999.999', email: 'kelas@example.com', classCode: 'X DKV 1' }),
      });

      assert.equal(response.status, 400);
      assert.match(await response.text(), /Masukkan kode yang benar\./);
    });
  } finally {
    cleanup();
  }
});
