import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from './helpers.js';
import { seedDemo } from '../src/seed.js';
import { createPresentationDemo } from '../src/presentation.js';
import { getDueReminderSlots, getReminderSlots } from '../src/reminders.js';

test('V6 presentation demo is repeatable and uses the shortened reminder window', () => {
  const { db, cleanup } = createTestDb();

  try {
    seedDemo(db);
    const first = createPresentationDemo(db);
    const second = createPresentationDemo(db);

    assert.equal(first.taskId, second.taskId);
    assert.equal(first.noteId, second.noteId);
    assert.equal(first.student.email, 'siswa-presentasi@example.com');

    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(first.taskId);
    const note = db.prepare('SELECT * FROM notes WHERE id = ?').get(first.noteId);
    assert.equal(task.title, 'Tugas Presentasi');
    assert.equal(task.created_by, first.student.id);
    assert.equal(note.title, 'Catatan Presentasi');
    assert.equal(note.shared_to_forum, 1);

    const all = getReminderSlots({
      dueAt: task.due_at,
      createdAt: task.created_at,
      status: 'pending',
      presentationMode: true,
    });
    assert.deepEqual(all.map((slot) => slot.key), ['h-1', 'h+1-1', 'h+1-2', 'h+1-3']);

    const now = new Date(new Date(task.due_at).getTime() - 2 * 60 * 1000);
    const due = getDueReminderSlots({
      dueAt: task.due_at,
      createdAt: task.created_at,
      now,
      status: 'pending',
      presentationMode: true,
    });
    assert.deepEqual(due.map((slot) => slot.key), ['h-1']);
  } finally {
    cleanup();
  }
});