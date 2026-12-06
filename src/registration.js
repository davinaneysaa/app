import { hashPassword } from './password.js';

const NIS_PATTERN = /^\d{5}\/\d{4}\.\d{3}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalize(input) {
  return {
    name: String(input.name ?? '').trim(),
    nis: String(input.nis ?? '').trim(),
    email: String(input.email ?? '').trim().toLowerCase(),
    password: String(input.password ?? ''),
    classCode: String(input.classCode ?? '').trim(),
  };
}

export function validateRegistration(db, input) {
  const values = normalize(input);
  const errors = {};

  if (values.name.length < 2 || values.name.length > 100) {
    errors.name = 'Nama lengkap wajib diisi.';
  }

  if (!NIS_PATTERN.test(values.nis)) {
    errors.nis = 'Format NIS tidak valid. Contoh: 12345/1234.123.';
  }

  if (!EMAIL_PATTERN.test(values.email)) {
    errors.email = 'Format email tidak valid.';
  }

  if (values.password.length < 6) {
    errors.password = 'Password minimal 6 karakter.';
  }

  const classRow = values.classCode
    ? db.prepare('SELECT id FROM classes WHERE code = ?').get(values.classCode)
    : undefined;

  if (!classRow) {
    errors.classCode = 'Masukkan kode yang benar.';
  }

  if (!errors.nis && values.nis) {
    const existing = db.prepare('SELECT id FROM users WHERE nis = ?').get(values.nis);
    if (existing) errors.nis = 'NIS sudah terdaftar. Gunakan NIS anda.';
  }

  if (!errors.email && values.email) {
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(values.email);
    if (existing) errors.email = 'Email telah digunakan.';
  }

  return { values: { ...values, classId: classRow?.id ?? null }, errors };
}

export function registerStudent(db, input) {
  const { values, errors } = validateRegistration(db, input);

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors, values };
  }

  try {
    const info = db
      .prepare(
        `INSERT INTO users (name, username, nis, email, password_hash, role, class_id)
         VALUES (?, NULL, ?, ?, ?, 'student', ?)`
      )
      .run(values.name, values.nis, values.email, hashPassword(values.password), values.classId);

    return { ok: true, userId: Number(info.lastInsertRowid) };
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) {
      const fieldErrors = {};
      const nisTaken = db.prepare('SELECT id FROM users WHERE nis = ?').get(values.nis);
      const emailTaken = db.prepare('SELECT id FROM users WHERE email = ?').get(values.email);

      if (nisTaken) fieldErrors.nis = 'NIS sudah terdaftar. Gunakan NIS anda.';
      if (emailTaken) fieldErrors.email = 'Email telah digunakan.';

      return { ok: false, errors: fieldErrors, values };
    }

    throw error;
  }
}
