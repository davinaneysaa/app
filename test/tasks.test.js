import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from './helpers.js';
import { seedDemo } from '../src/seed.js';
import { registerStudent } from '../src/registration.js';
import {
  canEditTask,
  createTask,
  deleteTask,
  getTaskForUser,
  listTasks,
  setTaskStatus,
  updateTask,
} from '../src/tasks.js';

const studentInput = {
  name: 'Siswa Tugas',
  nis: '12345/2025.001',
  email: 'tugas1@example.com',
  password: 'tugas123',
  classCode: 'XI PPLG 1',
};

const otherStudentInput = {
  ...studentInput,
  nis: '12345/2025.002',
  email: 'tugas2@example.com',
};

function user(db, id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

function addClass(db, code, name) {
  db.prepare('INSERT INTO classes (code, name) VALUES (?, ?)').run(code, name);
}

function createTaskInput(overrides = {}) {
  return {
    title: 'Tugas Matematika',
    subject: 'Matematika',
    due_at: '2026-12-31T23:59',
    description: 'Kerjakan soal harian',
    ...overrides,
  };
}

test('createTask validates and stores a class-wide task', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const student = user(db, registerStudent(db, studentInput).userId);

    const result = createTask(db, student, createTaskInput());
    assert.equal(result.ok, true);

    const task = getTaskForUser(db, result.taskId, student.id);
    assert.equal(task.title, 'Tugas Matematika');
    assert.equal(task.subject, 'Matematika');
    assert.equal(task.due_at, '2026-12-31T23:59');
    assert.equal(task.class_id, student.class_id);
    assert.equal(task.created_by, student.id);
    assert.equal(task.my_status, 'pending');

    const invalid = createTask(db, student, createTaskInput({ title: '', subject: '', due_at: 'bukan-tanggal' }));
    assert.equal(invalid.ok, false);
    assert.ok(invalid.errors.title);
    assert.ok(invalid.errors.subject);
    assert.ok(invalid.errors.due_at);
  } finally {
    cleanup();
  }
});

test('listTasks defaults to pending and filters by status and subject', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const student = user(db, registerStudent(db, studentInput).userId);

    const math = createTask(db, student, createTaskInput()).taskId;
    const bahasa = createTask(
      db,
      student,
      createTaskInput({ title: 'Tugas Bahasa', subject: 'Bahasa Indonesia' })
    ).taskId;

    assert.equal(setTaskStatus(db, math, student.id, 'done').ok, true);

    const done = listTasks(db, student, { status: 'done' });
    assert.equal(done.length, 1);
    assert.equal(done[0].id, math);

    const pending = listTasks(db, student, { status: 'pending' });
    assert.equal(pending.length, 1);
    assert.equal(pending[0].id, bahasa);

    const filtered = listTasks(db, student, { subject: 'Bahasa Indonesia' });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, bahasa);
  } finally {
    cleanup();
  }
});

test('setTaskStatus only allows students and only for their class', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const student = user(db, registerStudent(db, studentInput).userId);
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    const admin = user(db, db.prepare("SELECT id FROM users WHERE username = 'admin'").get().id);
    const task = createTask(db, student, createTaskInput());

    assert.equal(setTaskStatus(db, task.taskId, student.id, 'done').ok, true);
    assert.equal(
      db.prepare('SELECT status FROM task_status WHERE task_id = ? AND user_id = ?').get(task.taskId, student.id).status,
      'done'
    );

    assert.equal(setTaskStatus(db, task.taskId, teacher.id, 'done').status, 403);
    assert.equal(setTaskStatus(db, task.taskId, admin.id, 'done').status, 403);
    assert.equal(setTaskStatus(db, task.taskId, student.id, 'selesai').status, 400);
  } finally {
    cleanup();
  }
});

test('updateTask allows owners and teachers, but not other students or admin', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const student = user(db, registerStudent(db, studentInput).userId);
    const otherStudent = user(db, registerStudent(db, otherStudentInput).userId);
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    const admin = user(db, db.prepare("SELECT id FROM users WHERE username = 'admin'").get().id);
    const task = createTask(db, student, createTaskInput());

    assert.equal(updateTask(db, student, task.taskId, createTaskInput({ title: 'Judul Siswa' })).ok, true);
    assert.equal(getTaskForUser(db, task.taskId, student.id).title, 'Judul Siswa');

    assert.equal(updateTask(db, otherStudent, task.taskId, createTaskInput({ title: 'Salah' })).status, 403);
    assert.equal(updateTask(db, teacher, task.taskId, createTaskInput({ title: 'Judul Guru' })).ok, true);
    assert.equal(updateTask(db, admin, task.taskId, createTaskInput({ title: 'Salah' })).status, 403);
    assert.equal(canEditTask(admin, getTaskForUser(db, task.taskId, admin.id)), false);
  } finally {
    cleanup();
  }
});

test('updateTask and deleteTask reject students from another class', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    addClass(db, 'X DKV 1', 'Kelas X DKV 1');
    const student = user(db, registerStudent(db, studentInput).userId);
    const outsider = user(
      db,
      registerStudent(db, {
        ...studentInput,
        nis: '12345/2025.003',
        email: 'luar@example.com',
        classCode: 'X DKV 1',
      }).userId
    );
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    const task = createTask(db, student, createTaskInput());

    assert.equal(listTasks(db, outsider, { status: 'all' }).length, 0);
    assert.equal(updateTask(db, outsider, task.taskId, createTaskInput({ title: 'Salah' })).status, 403);
    assert.equal(deleteTask(db, outsider, task.taskId).status, 403);
    assert.equal(setTaskStatus(db, task.taskId, outsider.id, 'done').status, 403);
    assert.equal(canEditTask(outsider, getTaskForUser(db, task.taskId, outsider.id)), false);
    assert.equal(deleteTask(db, teacher, task.taskId).ok, true);
  } finally {
    cleanup();
  }
});

test('deleteTask removes a task for its owner or a teacher', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const student = user(db, registerStudent(db, studentInput).userId);
    const otherStudent = user(db, registerStudent(db, otherStudentInput).userId);
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    const admin = user(db, db.prepare("SELECT id FROM users WHERE username = 'admin'").get().id);
    const task = createTask(db, student, createTaskInput());

    assert.equal(deleteTask(db, otherStudent, task.taskId).status, 403);
    assert.equal(deleteTask(db, admin, task.taskId).status, 403);
    assert.equal(deleteTask(db, teacher, task.taskId).ok, true);
    assert.equal(getTaskForUser(db, task.taskId, student.id), null);
  } finally {
    cleanup();
  }
});
