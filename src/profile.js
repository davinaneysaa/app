import { hashPassword } from './password.js';

const NIS_PATTERN = /^\d{5}\/\d{4}\.\d{3}$/;
const NIP_PATTERN = /^\d{4,18}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalize(input) {
  return {
    name: String(input.name ?? '').trim(),
    identifier: String(input.identifier ?? '').trim(),
    username: String(input.username ?? '').trim(),
    email: String(input.email ?? '').trim().toLowerCase(),
    classCode: String(input.classCode ?? '').trim(),
    password: String(input.password ?? ''),
  };
}

export function validateProfile(db, user, input) {
  const values = normalize(input);
  const errors = {};

  if (values.name.length < 2 || values.name.length > 100) {
    errors.name = 'Nama lengkap wajib diisi.';
  }

  if (user.role === 'admin') {
    if (!values.username) {
      errors.username = 'Username wajib diisi.';
    } else {
      const existing = db
        .prepare('SELECT id FROM users WHERE username = ? AND id <> ?')
        .get(values.username, user.id);
      if (existing) errors.username = 'Username telah digunakan.';
    }
  } else {
    const identifierPattern = user.role === 'teacher' ? NIP_PATTERN : NIS_PATTERN;

    if (!identifierPattern.test(values.identifier)) {
      errors.identifier = user.role === 'teacher'
        ? 'Format NIP tidak valid.'
        : 'Format NIS tidak valid. Contoh: 12345/1234.123.';
    }

    if (!errors.identifier && values.identifier) {
      const existing = db
        .prepare('SELECT id FROM users WHERE nis = ? AND id <> ?')
        .get(values.identifier, user.id);
      if (existing) errors.identifier = 'NIS/NIP sudah terdaftar. Gunakan yang lain.';
    }

    if (!EMAIL_PATTERN.test(values.email)) {
      errors.email = 'Format email tidak valid.';
    }

    if (!errors.email && values.email) {
      const existing = db
        .prepare('SELECT id FROM users WHERE email = ? AND id <> ?')
        .get(values.email, user.id);
      if (existing) errors.email = 'Email telah digunakan.';
    }

    const classRow = db
      .prepare('SELECT id FROM classes WHERE code = ?')
      .get(values.classCode);

    if (!classRow) {
      errors.classCode = 'Masukkan kode yang benar.';
    }

    values.classId = classRow?.id ?? null;
  }

  if (values.password.length > 0 && values.password.length < 6) {
    errors.password = 'Password minimal 6 karakter.';
  }

  return { values, errors };
}

export function updateProfile(db, user, input) {
  const { values, errors } = validateProfile(db, user, input);

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors, values };
  }

  const passwordHash = values.password
    ? hashPassword(values.password)
    : user.password_hash;

  if (user.role === 'admin') {
    db.prepare(
      `UPDATE users
       SET name = ?, username = ?, password_hash = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(values.name, values.username, passwordHash, user.id);
  } else {
    db.prepare(
      `UPDATE users
       SET name = ?, nis = ?, email = ?, password_hash = ?, class_id = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      values.name,
      values.identifier,
      values.email,
      passwordHash,
      values.classId,
      user.id
    );
  }

  return { ok: true };
}
