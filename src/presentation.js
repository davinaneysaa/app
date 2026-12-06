import { createNote } from './notes.js';
import { createTask } from './tasks.js';
import { registerStudent } from './registration.js';

const DEMO_CLASS_CODE = 'XI PPLG 1';
const DEMO_STUDENT = {
  name: 'Siswa Presentasi',
  nis: '12345/2025.001',
  email: 'siswa-presentasi@example.com',
  password: 'siswa123',
  classCode: DEMO_CLASS_CODE,
};

function pad(value) {
  return String(value).padStart(2, '0');
}

function toWibInput(date) {
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(
    shifted.getUTCDate()
  )}T${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`;
}

export function createPresentationDemo(db) {
  const classRow = db
    .prepare('SELECT id FROM classes WHERE code = ?')
    .get(DEMO_CLASS_CODE);
  if (!classRow) {
    throw new Error('Kelas demo belum tersedia. Jalankan seedDemo terlebih dahulu.');
  }

  let student = db
    .prepare('SELECT * FROM users WHERE email = ?')
    .get(DEMO_STUDENT.email);
  if (!student) {
    const result = registerStudent(db, DEMO_STUDENT);
    if (!result.ok) {
      throw new Error(result.errors?.name ?? 'Gagal membuat akun siswa demo.');
    }
    student = db.prepare('SELECT * FROM users WHERE id = ?').get(result.userId);
  }

  const dueAt = toWibInput(new Date(Date.now() + 5 * 60 * 1000));
  const existingTask = db
    .prepare("SELECT * FROM tasks WHERE title = 'Tugas Presentasi'")
    .get();

  let taskId;
  if (existingTask) {
    db.prepare('UPDATE tasks SET due_at = ? WHERE id = ?').run(dueAt, existingTask.id);
    taskId = existingTask.id;
  } else {
    const result = createTask(db, student, {
      title: 'Tugas Presentasi',
      subject: 'Informatika',
      due_at: dueAt,
      description: 'Tugas untuk latihan presentasi.',
    });
    if (!result.ok) {
      throw new Error(result.errors?.title ?? 'Gagal membuat tugas demo.');
    }
    taskId = result.taskId;
  }

  const existingNote = db
    .prepare("SELECT * FROM notes WHERE title = 'Catatan Presentasi'")
    .get();

  let noteId;
  if (existingNote) {
    db.prepare('UPDATE notes SET shared_to_forum = 1 WHERE id = ?').run(existingNote.id);
    noteId = existingNote.id;
  } else {
    const result = createNote(db, student, {
      title: 'Catatan Presentasi',
      body: 'Catatan untuk presentasi.',
      shared_to_forum: 1,
    });
    if (!result.ok) {
      throw new Error(result.errors?.title ?? 'Gagal membuat catatan demo.');
    }
    noteId = result.noteId;
  }

  return {
    student,
    classId: classRow.id,
    taskId,
    noteId,
    dueAt,
  };
}