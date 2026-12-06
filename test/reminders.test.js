import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from './helpers.js';
import { seedDemo } from '../src/seed.js';
import { registerStudent } from '../src/registration.js';
import {
  getDueReminderSlots,
  getReminderSlots,
  runReminderTick,
} from '../src/reminders.js';
import { createMemoryEmailSink } from '../src/notifications.js';

const studentInput = {
  name: 'Siswa Reminder',
  nis: '12345/2025.401',
  email: 'reminder@example.com',
  password: 'reminder123',
  classCode: 'XI PPLG 1',
};

const outsideInput = {
  ...studentInput,
  name: 'Siswa Reminder Luar',
  nis: '12345/2025.402',
  email: 'reminder-outside@example.com',
  classCode: 'X DKV 1',
};

function user(db, id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

function addClass(db, code, name) {
  db.prepare('INSERT INTO classes (code, name) VALUES (?, ?)').run(code, name);
}

function wibToUtcDb(value) {
  const [date, time] = value.split(' ');
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute, second] = time.split(':').map(Number);
  return new Date(
    Date.UTC(year, month - 1, day, hour, minute, second) - 7 * 60 * 60 * 1000
  )
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
}

function insertTask(
  db,
  {
    dueAt,
    createdAtWib,
    classId,
    createdBy,
    title = 'Tugas Reminder',
    subject = 'Informatika',
  }
) {
  const createdAt = wibToUtcDb(createdAtWib);
  const info = db
    .prepare(
      `INSERT INTO tasks (class_id, title, description, subject, due_at, created_by, created_at, updated_at)
       VALUES (?, ?, '', ?, ?, ?, ?, ?)`
    )
    .run(classId, title, subject, dueAt, createdBy, createdAt, createdAt);
  return Number(info.lastInsertRowid);
}

test('normal schedule includes one daily H-1 reminder and three H+1 reminders', () => {
  const slots = getReminderSlots({
    dueAt: '2026-12-31T23:59',
    createdAt: '2026-12-20T09:00:00',
    status: 'pending',
  });

  const daily = slots.filter((slot) => slot.key.startsWith('daily-'));
  assert.equal(daily.length, 11);
  assert.equal(daily.filter((slot) => slot.key === 'daily-2026-12-30').length, 1);
  assert.equal(slots.some((slot) => slot.key.startsWith('daily-2026-12-31')), false);
  assert.equal(slots.filter((slot) => slot.key.startsWith('h+1-')).length, 3);
  assert.equal(slots.at(-1).key, 'h+1-3');
});

test('due slots send only the latest daily reminder, plus due H+1 reminders', () => {
  const slots = getDueReminderSlots({
    dueAt: '2026-12-31T23:59',
    createdAt: '2026-12-20T09:00:00',
    now: '2026-12-25T10:00:00+07:00',
    status: 'pending',
  });

  assert.deepEqual(slots.map((slot) => slot.key), ['daily-2026-12-25']);
});

test('H+1 sends three reminders only while the task is pending', () => {
  const pending = getDueReminderSlots({
    dueAt: '2026-12-31T23:59',
    createdAt: '2026-12-31T23:00:00',
    now: '2027-01-01T13:00:00+07:00',
    status: 'pending',
  });
  assert.deepEqual(pending.map((slot) => slot.key), ['h+1-1', 'h+1-2', 'h+1-3']);

  const done = getReminderSlots({
    dueAt: '2026-12-31T23:59',
    createdAt: '2026-12-31T23:00:00',
    status: 'done',
  });
  assert.deepEqual(done, []);
});

test('a task created less than 24 hours before the deadline still gets a catch-up reminder', () => {
  const slots = getDueReminderSlots({
    dueAt: '2026-12-31T23:59',
    createdAt: '2026-12-31T20:00:00',
    now: '2026-12-31T21:00:00+07:00',
    status: 'pending',
  });

  assert.deepEqual(slots.map((slot) => slot.key), ['catch-up']);
});

test('presentation mode compresses H-1 and H+1 into a short window', () => {
  const slots = getReminderSlots({
    dueAt: '2026-12-31T23:59',
    createdAt: '2026-12-31T20:00:00',
    status: 'pending',
    presentationMode: true,
  });

  assert.deepEqual(slots.map((slot) => slot.key), [
    'h-1',
    'h+1-1',
    'h+1-2',
    'h+1-3',
  ]);
  assert.equal(slots[0].time, '2026-12-31T16:57:00.000Z');
  assert.equal(slots.at(-1).time, '2026-12-31T17:02:00.000Z');
});

test('scheduler sends one late H-1 reminder and does not resend', async () => {
  const { db, cleanup } = createTestDb();
  const emailSink = createMemoryEmailSink();

  try {
    seedDemo(db);
    const student = user(db, registerStudent(db, studentInput).userId);
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    insertTask(db, {
      dueAt: '2026-12-31T23:59',
      createdAtWib: '2026-12-20 09:00:00',
      classId: student.class_id,
      createdBy: teacher.id,
    });

    const first = await runReminderTick({
      db,
      emailSink,
      now: new Date('2026-12-30T10:00:00+07:00'),
    });
    assert.equal(first.sent, 1);
    assert.equal(emailSink.messages.length, 1);
    assert.equal(emailSink.messages[0].to, student.email);
    assert.equal(emailSink.messages[0].bucket, 'daily-2026-12-30');
    assert.equal(emailSink.messages[0].type, 'reminder');

    const second = await runReminderTick({
      db,
      emailSink,
      now: new Date('2026-12-30T10:00:00+07:00'),
    });
    assert.equal(second.sent, 0);
    assert.equal(emailSink.messages.length, 1);
  } finally {
    cleanup();
  }
});

test('scheduler sends all three H+1 reminders and skips finished tasks', async () => {
  const { db, cleanup } = createTestDb();
  const emailSink = createMemoryEmailSink();

  try {
    seedDemo(db);
    const student = user(db, registerStudent(db, studentInput).userId);
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    const taskId = insertTask(db, {
      dueAt: '2026-12-31T23:59',
      createdAtWib: '2026-12-31 23:00:00',
      classId: student.class_id,
      createdBy: teacher.id,
    });

    const sent = await runReminderTick({
      db,
      emailSink,
      now: new Date('2027-01-01T13:00:00+07:00'),
    });
    assert.equal(sent.sent, 3);
    assert.deepEqual(
      emailSink.messages.map((message) => message.bucket),
      ['h+1-1', 'h+1-2', 'h+1-3']
    );
    assert.equal(
      db.prepare('SELECT COUNT(*) AS n FROM reminders WHERE task_id = ? AND sent_at IS NOT NULL').get(taskId).n,
      3
    );

    db.prepare('UPDATE task_status SET status = ? WHERE task_id = ? AND user_id = ?').run(
      'done',
      taskId,
      student.id
    );
    const afterDone = await runReminderTick({
      db,
      emailSink,
      now: new Date('2027-01-02T13:00:00+07:00'),
    });
    assert.equal(afterDone.sent, 0);
  } finally {
    cleanup();
  }
});

test('scheduler does not notify students outside the task class', async () => {
  const { db, cleanup } = createTestDb();
  const emailSink = createMemoryEmailSink();

  try {
    seedDemo(db);
    addClass(db, 'X DKV 1', 'Kelas X DKV 1');
    const student = user(db, registerStudent(db, studentInput).userId);
    const outside = user(db, registerStudent(db, outsideInput).userId);
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    insertTask(db, {
      dueAt: '2026-12-31T23:59',
      createdAtWib: '2026-12-20 09:00:00',
      classId: student.class_id,
      createdBy: teacher.id,
    });

    await runReminderTick({
      db,
      emailSink,
      now: new Date('2026-12-30T10:00:00+07:00'),
    });

    assert.equal(emailSink.messages.length, 1);
    assert.equal(emailSink.messages[0].to, student.email);
    assert.equal(emailSink.messages.some((message) => message.to === outside.email), false);
  } finally {
    cleanup();
  }
});

test('scheduler catches up a task created less than 24 hours before the deadline', async () => {
  const { db, cleanup } = createTestDb();
  const emailSink = createMemoryEmailSink();

  try {
    seedDemo(db);
    const student = user(db, registerStudent(db, studentInput).userId);
    const teacher = user(db, db.prepare("SELECT id FROM users WHERE role = 'teacher'").get().id);
    insertTask(db, {
      dueAt: '2026-12-31T23:59',
      createdAtWib: '2026-12-31 20:00:00',
      classId: student.class_id,
      createdBy: teacher.id,
    });

    const result = await runReminderTick({
      db,
      emailSink,
      now: new Date('2026-12-31T21:00:00+07:00'),
    });

    assert.equal(result.sent, 1);
    assert.equal(emailSink.messages[0].bucket, 'catch-up');
  } finally {
    cleanup();
  }
});