import test from 'node:test';
import assert from 'node:assert/strict';
import { registerStudent } from '../src/registration.js';
import { verifyPassword } from '../src/password.js';
import { createTestDb } from './helpers.js';
import { seedDemo } from '../src/seed.js';

const validInput = {
  name: 'Siswa Baru',
  nis: '12345/1234.123',
  email: 'baru@example.com',
  password: 'rahasia123',
  classCode: 'XI PPLG 1',
};

test('registerStudent creates a student with a hashed password', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const result = registerStudent(db, validInput);

    assert.equal(result.ok, true);

    const user = db.prepare('SELECT * FROM users WHERE nis = ?').get(validInput.nis);
    const classRow = db.prepare('SELECT id FROM classes WHERE code = ?').get(validInput.classCode);

    assert.equal(user.name, validInput.name);
    assert.equal(user.email, validInput.email);
    assert.equal(user.role, 'student');
    assert.equal(user.class_id, classRow.id);
    assert.equal(user.password_hash === validInput.password, false);
    assert.equal(verifyPassword(validInput.password, user.password_hash), true);
  } finally {
    cleanup();
  }
});

test('registerStudent rejects a duplicate NIS', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    assert.equal(registerStudent(db, validInput).ok, true);

    const result = registerStudent(db, {
      ...validInput,
      email: 'beda@example.com',
    });

    assert.equal(result.ok, false);
    assert.match(result.errors.nis, /gunakan NIS anda/i);
    assert.equal(
      db.prepare('SELECT COUNT(*) AS n FROM users WHERE nis = ?').get(validInput.nis).n,
      1
    );
  } finally {
    cleanup();
  }
});

test('registerStudent rejects a duplicate email', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    assert.equal(registerStudent(db, validInput).ok, true);

    const result = registerStudent(db, {
      ...validInput,
      nis: '12345/9999.999',
    });

    assert.equal(result.ok, false);
    assert.match(result.errors.email, /email telah digunakan/i);
    assert.equal(
      db.prepare('SELECT COUNT(*) AS n FROM users WHERE email = ?').get(validInput.email).n,
      1
    );
  } finally {
    cleanup();
  }
});

test('registerStudent rejects an unknown class code with the required message', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const result = registerStudent(db, {
      ...validInput,
      nis: '12345/9999.999',
      email: 'kelas@example.com',
      classCode: 'X DKV 1',
    });

    assert.equal(result.ok, false);
    assert.equal(result.errors.classCode, 'Masukkan kode yang benar.');
  } finally {
    cleanup();
  }
});

test('registerStudent rejects invalid NIS, email, and password', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);

    assert.match(registerStudent(db, { ...validInput, nis: 'bukan-nis' }).errors.nis, /format NIS/i);
    assert.match(registerStudent(db, { ...validInput, email: 'bukan-email' }).errors.email, /format email/i);
    assert.ok(registerStudent(db, { ...validInput, password: '' }).errors.password);
    assert.ok(registerStudent(db, { ...validInput, name: '' }).errors.name);
  } finally {
    cleanup();
  }
});
