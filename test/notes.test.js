import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from './helpers.js';
import { seedDemo } from '../src/seed.js';
import { registerStudent } from '../src/registration.js';
import { hashPassword } from '../src/password.js';
import { createTask } from '../src/tasks.js';
import {
  canCommentOnNote,
  canEditNote,
  canViewNote,
  createNote,
  deleteNote,
  getNote,
  listNotesForUser,
  updateNote,
} from '../src/notes.js';
import { addComment, listComments } from '../src/comments.js';
import {
  createMemoryEmailSink,
  createNotifier,
  listNotifications,
  markAllNotificationsRead,
} from '../src/notifications.js';

const studentA = {
  name: 'Siswa Catatan A',
  nis: '12345/2025.201',
  email: 'catatan-a@example.com',
  password: 'catatan123',
  classCode: 'XI PPLG 1',
};

const studentB = {
  ...studentA,
  name: 'Siswa Catatan B',
  nis: '12345/2025.202',
  email: 'catatan-b@example.com',
};

const studentOutside = {
  ...studentA,
  name: 'Siswa Luar',
  nis: '12345/2025.203',
  email: 'catatan-outside@example.com',
  classCode: 'X DKV 1',
};

function user(db, id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

function addClass(db, code, name) {
  db.prepare('INSERT INTO classes (code, name) VALUES (?, ?)').run(code, name);
}

function noteInput(overrides = {}) {
  return {
    title: 'Catatan Belajar',
    body: 'Ringkasan materi',
    shared_to_forum: 0,
    ...overrides,
  };
}

test('private notes are only visible to their owner', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const a = user(db, registerStudent(db, studentA).userId);
    const b = user(db, registerStudent(db, studentB).userId);
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    const admin = user(db, db.prepare("SELECT id FROM users WHERE username = 'admin'").get().id);

    const created = createNote(db, a, noteInput());
    assert.equal(created.ok, true);
    const note = getNote(db, created.noteId);
    assert.equal(note.owner_id, a.id);
    assert.equal(note.shared_to_forum, 0);

    assert.equal(canViewNote(a, note), true);
    assert.equal(canViewNote(b, note), false);
    assert.equal(canViewNote(teacher, note), false);
    assert.equal(canViewNote(admin, note), false);
    assert.equal(listNotesForUser(db, b).length, 0);
    assert.equal(listNotesForUser(db, teacher).length, 0);
    assert.equal(listNotesForUser(db, admin).length, 0);
  } finally {
    cleanup();
  }
});

test('shared notes are visible to the class, teacher, and admin, but not outside the class', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    addClass(db, 'X DKV 1', 'Kelas X DKV 1');
    const a = user(db, registerStudent(db, studentA).userId);
    const b = user(db, registerStudent(db, studentB).userId);
    const outside = user(
      db,
      registerStudent(db, {
        ...studentOutside,
        classCode: 'X DKV 1',
      }).userId
    );
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    const admin = user(db, db.prepare("SELECT id FROM users WHERE username = 'admin'").get().id);

    const created = createNote(db, a, noteInput({ shared_to_forum: 1 }));
    const note = getNote(db, created.noteId);

    assert.equal(canViewNote(b, note), true);
    assert.equal(canViewNote(teacher, note), true);
    assert.equal(canViewNote(admin, note), true);
    assert.equal(canViewNote(outside, note), false);
    assert.equal(listNotesForUser(db, b).length, 1);
    assert.equal(listNotesForUser(db, teacher).length, 1);
    assert.equal(listNotesForUser(db, admin).length, 1);
    assert.equal(listNotesForUser(db, outside).length, 0);
  } finally {
    cleanup();
  }
});

test('teacher notes are shared automatically and only the owner can edit or delete them', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const a = user(db, registerStudent(db, studentA).userId);
    const b = user(db, registerStudent(db, studentB).userId);
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);

    const created = createNote(db, teacher, noteInput({ shared_to_forum: 0 }));
    assert.equal(created.ok, true);
    assert.equal(created.sharedToForum, 1);

    const note = getNote(db, created.noteId);
    assert.equal(note.shared_to_forum, 1);
    assert.equal(canViewNote(a, note), true);
    assert.equal(canEditNote(b, note), false);
    assert.equal(updateNote(db, b, note.id, noteInput({ title: 'Salah' })).status, 403);
    assert.equal(deleteNote(db, b, note.id).status, 403);
  } finally {
    cleanup();
  }
});

test('students can edit, share, and delete only their own notes', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const a = user(db, registerStudent(db, studentA).userId);
    const b = user(db, registerStudent(db, studentB).userId);
    const noteId = createNote(db, a, noteInput()).noteId;

    assert.equal(updateNote(db, b, noteId, noteInput({ title: 'Salah' })).status, 403);
    assert.equal(deleteNote(db, b, noteId).status, 403);

    const shared = updateNote(db, a, noteId, noteInput({ title: 'Diperbarui', shared_to_forum: 1 }));
    assert.equal(shared.ok, true);
    assert.equal(shared.sharedChanged, true);
    assert.equal(shared.isShared, true);
    assert.equal(getNote(db, noteId).shared_to_forum, 1);
    assert.equal(canViewNote(b, getNote(db, noteId)), true);

    assert.equal(deleteNote(db, a, noteId).ok, true);
    assert.equal(getNote(db, noteId), null);
  } finally {
    cleanup();
  }
});

test('comments are visible and only allowed on visible notes', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const a = user(db, registerStudent(db, studentA).userId);
    const b = user(db, registerStudent(db, studentB).userId);
    const noteId = createNote(db, a, noteInput({ shared_to_forum: 1 })).noteId;
    const note = getNote(db, noteId);

    assert.equal(canCommentOnNote(b, note), true);
    assert.equal(canCommentOnNote(a, note), true);

    const added = addComment(db, {
      targetType: 'note',
      targetId: note.id,
      authorId: b.id,
      body: 'Ringkasan yang membantu',
    });
    assert.equal(added.ok, true);

    const comments = listComments(db, 'note', note.id);
    assert.equal(comments.length, 1);
    assert.equal(comments[0].author_name, 'Siswa Catatan B');
    assert.equal(comments[0].body, 'Ringkasan yang membantu');
  } finally {
    cleanup();
  }
});

test('class-wide post notifications stay inside the class and go to email sink', async () => {
  const { db, cleanup } = createTestDb();
  const emailSink = createMemoryEmailSink();

  try {
    seedDemo(db);
    addClass(db, 'X DKV 1', 'Kelas X DKV 1');
    const a = user(db, registerStudent(db, studentA).userId);
    const b = user(db, registerStudent(db, studentB).userId);
    const outside = user(
      db,
      registerStudent(db, { ...studentOutside, classCode: 'X DKV 1' }).userId
    );
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    const notifier = createNotifier(db, emailSink);
    const task = createTask(db, a, {
      title: 'Tugas Notifikasi',
      subject: 'Informatika',
      due_at: '2026-12-31T23:59',
    });

    notifier.notifyClassPost({
      classId: a.class_id,
      actorId: a.id,
      type: 'task',
      title: 'Tugas baru: Tugas Notifikasi',
      body: 'Informatika — tenggat 2026-12-31T23:59',
      targetType: 'task',
      targetId: task.taskId,
    });

    const notificationsA = listNotifications(db, a.id);
    const notificationsB = listNotifications(db, b.id);
    const notificationsOutside = listNotifications(db, outside.id);
    const notificationsTeacher = listNotifications(db, teacher.id);

    assert.equal(notificationsA.length, 0);
    assert.equal(notificationsB.length, 1);
    assert.equal(notificationsOutside.length, 0);
    assert.equal(notificationsTeacher.length, 1);
    assert.equal(emailSink.messages.length, 2);
    assert.deepEqual(
      emailSink.messages.map((message) => message.to).sort(),
      [b.email, teacher.email].sort()
    );

    markAllNotificationsRead(db, b.id);
    assert.equal(unreadCount(db, b.id), 0);
  } finally {
    cleanup();
  }
});

test('comment notifications go to the post author and not to the commenter', async () => {
  const { db, cleanup } = createTestDb();
  const emailSink = createMemoryEmailSink();

  try {
    seedDemo(db);
    const a = user(db, registerStudent(db, studentA).userId);
    const b = user(db, registerStudent(db, studentB).userId);
    const notifier = createNotifier(db, emailSink);
    const task = createTask(db, a, {
      title: 'Tugas Komentar',
      subject: 'Matematika',
      due_at: '2026-12-31T23:59',
    });

    notifier.notifyComment({
      targetAuthorId: a.id,
      commenterId: b.id,
      targetType: 'task',
      targetId: task.taskId,
      title: task.title,
      commentBody: 'Saya sudah baca',
    });

    const notificationsA = listNotifications(db, a.id);
    const notificationsB = listNotifications(db, b.id);
    assert.equal(notificationsA.length, 1);
    assert.equal(notificationsB.length, 0);
    assert.equal(emailSink.messages.length, 1);
    assert.equal(emailSink.messages[0].to, a.email);
  } finally {
    cleanup();
  }
});

function unreadCount(db, userId) {
  return db
    .prepare(
      `SELECT COUNT(*) AS count FROM notifications
       WHERE user_id = ? AND read_at IS NULL`
    )
    .get(userId).count;
}