import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { openDatabase, migrate } from './db.js';
import { hashPassword } from './password.js';

export function seedDemo(db) {
  const classCode = 'XI PPLG 1';
  const existingClass = db.prepare('SELECT id FROM classes WHERE code = ?').get(classCode);
  let classId;

  if (existingClass) {
    classId = existingClass.id;
  } else {
    const info = db
      .prepare('INSERT INTO classes (code, name) VALUES (?, ?)')
      .run(classCode, 'Kelas XI PPLG 1');
    classId = Number(info.lastInsertRowid);
  }

  const existingAdmin = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  if (!existingAdmin) {
    db.prepare(
      `INSERT INTO users (name, username, nis, email, password_hash, role, class_id)
       VALUES (?, ?, NULL, NULL, ?, 'admin', NULL)`
    ).run('Administrator', 'admin', hashPassword('admin123'));
  }

  // Kolom `nis` dipakai sebagai identitas unik; untuk guru nilainya NIP.
  const teacherNip = '1998000001';
  const existingTeacher = db
    .prepare("SELECT id FROM users WHERE role = 'teacher' AND nis = ?")
    .get(teacherNip);
  if (!existingTeacher) {
    db.prepare(
      `INSERT INTO users (name, username, nis, email, password_hash, role, class_id)
       VALUES (?, NULL, ?, ?, ?, 'teacher', ?)`
    ).run('Guru Wali', teacherNip, 'guru@example.com', hashPassword('guru123'), classId);
  }

  return { classId };
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const db = openDatabase(config.databasePath);
  try {
    migrate(db);
    const result = seedDemo(db);
    console.log(`Seed siap: kelas id=${result.classId}, admin=admin (password demo).`);
  } finally {
    db.close();
  }
}
