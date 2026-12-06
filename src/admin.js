import { hashPassword } from './password.js';

const NIS_PATTERN = /^\d{5}\/\d{4}\.\d{3}$/;
const NIP_PATTERN = /^\d{4,18}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(value) {
  return String(value ?? '').trim();
}

function validateAccount(db, input, { role, id = null, requirePassword = false } = {}) {
  const values = {
    name: text(input.name),
    identifier: text(input.nis ?? input.identifier),
    email: text(input.email).toLowerCase(),
    password: String(input.password ?? ''),
    classCode: text(input.classCode ?? input.class_code),
  };
  const errors = {};

  if (values.name.length < 2 || values.name.length > 100) {
    errors.name = 'Nama lengkap wajib diisi (2-100 karakter).';
  }

  const identifierPattern = role === 'student' ? NIS_PATTERN : NIP_PATTERN;
  if (!identifierPattern.test(values.identifier)) {
    errors.identifier =
      role === 'student'
        ? 'Format NIS tidak valid. Contoh: 12345/1234.123.'
        : 'Format NIP tidak valid.';
  }

  if (!EMAIL_PATTERN.test(values.email)) {
    errors.email = 'Format email tidak valid.';
  }

  if (requirePassword && values.password.length === 0) {
    errors.password = 'Password wajib diisi.';
  } else if (values.password.length > 0 && values.password.length < 6) {
    errors.password = 'Password minimal 6 karakter.';
  }

  const classRow = values.classCode
    ? db.prepare('SELECT id FROM classes WHERE code = ?').get(values.classCode)
    : undefined;
  if (!classRow) {
    errors.classCode = 'Masukkan kode yang benar.';
  }

  if (!errors.identifier && values.identifier) {
    const existing = db
      .prepare('SELECT id FROM users WHERE nis = ? AND id <> ?')
      .get(values.identifier, id ?? -1);
    if (existing) errors.identifier = 'NIS/NIP sudah terdaftar. Gunakan yang lain.';
  }

  if (!errors.email && values.email) {
    const existing = db
      .prepare('SELECT id FROM users WHERE email = ? AND id <> ?')
      .get(values.email, id ?? -1);
    if (existing) errors.email = 'Email telah digunakan.';
  }

  return { values: { ...values, classId: classRow?.id ?? null }, errors };
}

function insertAccount(db, role, values) {
  const info = db
    .prepare(
      `INSERT INTO users (name, nis, email, password_hash, role, class_id)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      values.name,
      values.identifier,
      values.email,
      hashPassword(values.password),
      role,
      values.classId
    );

  return Number(info.lastInsertRowid);
}

function uniqueFieldErrors(db, values) {
  const errors = {};
  const nis = db.prepare('SELECT id FROM users WHERE nis = ?').get(values.identifier);
  const email = db.prepare('SELECT id FROM users WHERE email = ?').get(values.email);

  if (nis) errors.identifier = 'NIS/NIP sudah terdaftar. Gunakan yang lain.';
  if (email) errors.email = 'Email telah digunakan.';

  return errors;
}

export function createStudent(db, input) {
  const { values, errors } = validateAccount(db, input, { role: 'student', requirePassword: true });
  if (Object.keys(errors).length > 0) {
    return { ok: false, status: 400, errors, values };
  }

  try {
    return { ok: true, userId: insertAccount(db, 'student', values) };
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) {
      return { ok: false, status: 400, errors: uniqueFieldErrors(db, values), values };
    }
    throw error;
  }
}

export function createTeacher(db, input) {
  const { values, errors } = validateAccount(db, input, { role: 'teacher', requirePassword: true });
  if (Object.keys(errors).length > 0) {
    return { ok: false, status: 400, errors, values };
  }

  try {
    return { ok: true, userId: insertAccount(db, 'teacher', values) };
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) {
      return { ok: false, status: 400, errors: uniqueFieldErrors(db, values), values };
    }
    throw error;
  }
}

function updateAccount(db, role, adminId, id, input) {
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!existing) return { ok: false, status: 404, errors: {}, values: {} };
  if (existing.role === 'admin') return { ok: false, status: 403, errors: {}, values: {} };
  if (existing.id === adminId) return { ok: false, status: 403, errors: {}, values: {} };

  const { values, errors } = validateAccount(db, input, {
    role: existing.role,
    id,
    requirePassword: false,
  });
  if (Object.keys(errors).length > 0) {
    return { ok: false, status: 400, errors, values };
  }

  db.prepare(
    `UPDATE users
     SET name = ?, nis = ?, email = ?, password_hash = ?, class_id = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    values.name,
    values.identifier,
    values.email,
    values.password ? hashPassword(values.password) : existing.password_hash,
    values.classId,
    id
  );

  return { ok: true, userId: id };
}

export function updateStudent(db, adminId, id, input) {
  return updateAccount(db, 'student', adminId, id, input);
}

export function updateTeacher(db, adminId, id, input) {
  return updateAccount(db, 'teacher', adminId, id, input);
}

export function getAccountWithClass(db, id) {
  return (
    db
      .prepare(
        `SELECT u.*, c.code AS class_code, c.name AS class_name
         FROM users u
         LEFT JOIN classes c ON c.id = u.class_id
         WHERE u.id = ?`
      )
      .get(id) ?? null
  );
}

export function listStudents(db) {
  return db
    .prepare(
      `SELECT u.*, c.code AS class_code, c.name AS class_name
       FROM users u
       LEFT JOIN classes c ON c.id = u.class_id
       WHERE u.role = 'student'
       ORDER BY u.name, u.id`
    )
    .all();
}

export function listTeachers(db) {
  return db
    .prepare(
      `SELECT u.*, c.code AS class_code, c.name AS class_name
       FROM users u
       LEFT JOIN classes c ON c.id = u.class_id
       WHERE u.role = 'teacher'
       ORDER BY u.name, u.id`
    )
    .all();
}

export function toggleUserActive(db, adminId, id) {
  const user = getAccountWithClass(db, id);
  if (!user) return { ok: false, status: 404, errors: {}, values: {} };
  if (user.role === 'admin') return { ok: false, status: 403, errors: {}, values: {} };
  if (user.id === adminId) return { ok: false, status: 403, errors: {}, values: {} };

  const nextActive = user.is_active ? 0 : 1;
  db.prepare('UPDATE users SET is_active = ?, updated_at = datetime(\'now\') WHERE id = ?').run(
    nextActive,
    id
  );

  if (!nextActive) {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  }

  return { ok: true, isActive: nextActive === 1 };
}

export function deleteUser(db, adminId, id) {
  const user = getAccountWithClass(db, id);
  if (!user) return { ok: false, status: 404, errors: {}, values: {} };
  if (user.role === 'admin') return { ok: false, status: 403, errors: {}, values: {} };
  if (user.id === adminId) return { ok: false, status: 403, errors: {}, values: {} };

  const dependencies = {
    tasks: db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE created_by = ?').get(id).n,
    notes: db.prepare('SELECT COUNT(*) AS n FROM notes WHERE owner_id = ?').get(id).n,
    comments: db.prepare('SELECT COUNT(*) AS n FROM comments WHERE author_id = ?').get(id).n,
  };
  const totalDependencies = Object.values(dependencies).reduce((sum, count) => sum + count, 0);

  if (totalDependencies > 0) {
    return {
      ok: false,
      status: 409,
      errors: {},
      values: {},
      error: 'Akun masih memiliki tugas, catatan, atau komentar. Gunakan nonaktifkan.',
    };
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  return { ok: true };
}

function validateClass(db, input, id = null) {
  const values = { name: text(input.name), code: text(input.code) };
  const errors = {};

  if (values.name.length < 2 || values.name.length > 100) {
    errors.name = 'Nama kelas wajib diisi (2-100 karakter).';
  }

  if (values.code.length < 2 || values.code.length > 50) {
    errors.code = 'Kode kelas wajib diisi (2-50 karakter).';
  }

  if (!errors.code) {
    const existing = db
      .prepare('SELECT id FROM classes WHERE code = ? AND id <> ?')
      .get(values.code, id ?? -1);
    if (existing) errors.code = 'Kode kelas sudah digunakan.';
  }

  return { values, errors };
}

export function createClass(db, input) {
  const { values, errors } = validateClass(db, input);
  if (Object.keys(errors).length > 0) {
    return { ok: false, status: 400, errors, values };
  }

  try {
    const info = db.prepare('INSERT INTO classes (code, name) VALUES (?, ?)').run(
      values.code,
      values.name
    );
    return { ok: true, classId: Number(info.lastInsertRowid) };
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) {
      return { ok: false, status: 400, errors: { code: 'Kode kelas sudah digunakan.' }, values };
    }
    throw error;
  }
}

export function updateClass(db, id, input) {
  const existing = db.prepare('SELECT * FROM classes WHERE id = ?').get(id);
  if (!existing) return { ok: false, status: 404, errors: {}, values: {} };

  const { values, errors } = validateClass(db, input, id);
  if (Object.keys(errors).length > 0) {
    return { ok: false, status: 400, errors, values };
  }

  db.prepare('UPDATE classes SET code = ?, name = ? WHERE id = ?').run(
    values.code,
    values.name,
    id
  );
  return { ok: true, classId: id };
}

export function listClasses(db) {
  return db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM users u WHERE u.class_id = c.id) AS user_count,
              (SELECT COUNT(*) FROM tasks t WHERE t.class_id = c.id) AS task_count
       FROM classes c
       ORDER BY c.code, c.id`
    )
    .all();
}

export function getAdminDashboard(db) {
  const users = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  const activeUsers = db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_active = 1').get().n;
  const students = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'student'").get().n;
  const teachers = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'teacher'").get().n;
  const admins = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get().n;
  const classes = db.prepare('SELECT COUNT(*) AS n FROM classes').get().n;
  const tasks = db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n;
  const notes = db.prepare('SELECT COUNT(*) AS n FROM notes WHERE shared_to_forum = 1').get().n;

  const accounts = db
    .prepare(
      `SELECT u.id, u.name, u.username, u.nis, u.email, u.role, u.class_id,
              u.is_active, c.code AS class_code, c.name AS class_name,
              CASE WHEN u.role = 'admin' THEN u.username ELSE u.nis END AS identifier
       FROM users u
       LEFT JOIN classes c ON c.id = u.class_id
       ORDER BY CASE u.role WHEN 'student' THEN 1 WHEN 'teacher' THEN 2 ELSE 0 END, u.name, u.id`
    )
    .all();

  const taskRows = db
    .prepare(
      `SELECT t.*, u.name AS created_by_name, c.name AS class_name
       FROM tasks t
       JOIN users u ON u.id = t.created_by
       LEFT JOIN classes c ON c.id = t.class_id
       ORDER BY t.id DESC`
    )
    .all();

  const noteRows = db
    .prepare(
      `SELECT n.*, u.name AS owner_name, u.role AS owner_role, c.name AS class_name
       FROM notes n
       JOIN users u ON u.id = n.owner_id
       LEFT JOIN classes c ON c.id = u.class_id
       WHERE n.shared_to_forum = 1
       ORDER BY n.id DESC`
    )
    .all();

  return {
    counts: {
      users,
      activeUsers,
      students,
      teachers,
      admins,
      classes,
      tasks,
      notes,
    },
    accounts,
    taskRows,
    noteRows,
  };
}