import { deleteCommentsForTarget } from './comments.js';

const DUE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

function normalizeTaskInput(input) {
  return {
    title: String(input.title ?? '').trim(),
    subject: String(input.subject ?? '').trim(),
    due_at: String(input.due_at ?? input.dueAt ?? '').trim(),
    description: String(input.description ?? '').trim(),
  };
}

function validateTaskInput(input) {
  const values = normalizeTaskInput(input);
  const errors = {};

  if (values.title.length < 2 || values.title.length > 200) {
    errors.title = 'Judul wajib diisi (2-200 karakter).';
  }

  if (values.subject.length < 2 || values.subject.length > 100) {
    errors.subject = 'Mata pelajaran wajib diisi (2-100 karakter).';
  }

  if (!DUE_PATTERN.test(values.due_at) || Number.isNaN(Date.parse(values.due_at))) {
    errors.due_at = 'Tanggal tenggat tidak valid.';
  }

  if (values.description.length > 2000) {
    errors.description = 'Deskripsi maksimal 2000 karakter.';
  }

  return { values, errors };
}

export function createTask(db, user, input) {
  if (user.role === 'admin') {
    return { ok: false, status: 403, errors: {}, values: normalizeTaskInput(input) };
  }

  const { values, errors } = validateTaskInput(input);
  if (Object.keys(errors).length > 0) {
    return { ok: false, status: 400, errors, values };
  }

  if (!user.class_id) {
    return { ok: false, status: 400, errors: {}, values };
  }

  const info = db
    .prepare(
      `INSERT INTO tasks (class_id, title, description, subject, due_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(user.class_id, values.title, values.description, values.subject, values.due_at, user.id);

  return { ok: true, taskId: Number(info.lastInsertRowid) };
}

export function getTaskForUser(db, taskId, viewerId) {
  const task = db
    .prepare(
      `SELECT t.*, u.name AS created_by_name, c.name AS class_name
       FROM tasks t
       JOIN users u ON u.id = t.created_by
       LEFT JOIN classes c ON c.id = t.class_id
       WHERE t.id = ?`
    )
    .get(taskId);

  if (!task) return null;

  const status = db
    .prepare('SELECT status FROM task_status WHERE task_id = ? AND user_id = ?')
    .get(taskId, viewerId);

  return { ...task, my_status: status?.status ?? 'pending' };
}

export function canEditTask(user, task) {
  if (user.role === 'admin') return false;
  if (user.role === 'teacher') return task.class_id === user.class_id;
  return task.created_by === user.id && task.class_id === user.class_id;
}

export function canViewTask(user, task) {
  return Boolean(task) && (user.role === 'admin' || task.class_id === user.class_id);
}

export function canCommentOnTask(user, task) {
  return Boolean(task) && user.role !== 'admin' && task.class_id === user.class_id;
}

export function canChangeTaskStatus(user, task) {
  return user.role === 'student' && task.class_id === user.class_id;
}

export function updateTask(db, user, taskId, input) {
  const task = getTaskForUser(db, taskId, user.id);

  if (!task) {
    return { ok: false, status: 404, errors: {}, values: normalizeTaskInput(input) };
  }

  if (!canEditTask(user, task)) {
    return { ok: false, status: 403, errors: {}, values: normalizeTaskInput(input) };
  }

  const { values, errors } = validateTaskInput(input);
  if (Object.keys(errors).length > 0) {
    return { ok: false, status: 400, errors, values };
  }

  db.prepare(
    `UPDATE tasks
     SET title = ?, description = ?, subject = ?, due_at = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(values.title, values.description, values.subject, values.due_at, taskId);

  return { ok: true, taskId };
}

export function deleteTask(db, user, taskId) {
  const task = getTaskForUser(db, taskId, user.id);

  if (!task) return { ok: false, status: 404 };
  if (!canEditTask(user, task)) return { ok: false, status: 403 };

  deleteCommentsForTarget(db, 'task', taskId);
  db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);
  return { ok: true };
}

export function setTaskStatus(db, taskId, userId, status) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const task = getTaskForUser(db, taskId, userId);

  if (!user || !task) return { ok: false, status: 404 };
  if (!canChangeTaskStatus(user, task)) return { ok: false, status: 403 };
  if (status !== 'pending' && status !== 'done') return { ok: false, status: 400 };

  db.prepare(
    `INSERT INTO task_status (task_id, user_id, status, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(task_id, user_id)
     DO UPDATE SET status = excluded.status, updated_at = datetime('now')`
  ).run(taskId, userId, status);

  return { ok: true };
}

export function listTasks(db, user, filters = {}) {
  const status = filters.status ?? 'all';
  const subject = filters.subject ?? '';
  const params = [user.id];
  const where = [];

  if (user.role !== 'admin') {
    where.push('t.class_id = ?');
    params.push(user.class_id);
  }

  if (status === 'pending' || status === 'done') {
    where.push("COALESCE(ts.status, 'pending') = ?");
    params.push(status);
  }

  if (subject) {
    where.push('t.subject = ?');
    params.push(subject);
  }

  return db
    .prepare(
      `SELECT t.*, u.name AS created_by_name, c.name AS class_name,
              COALESCE(ts.status, 'pending') AS my_status
       FROM tasks t
       JOIN users u ON u.id = t.created_by
       LEFT JOIN classes c ON c.id = t.class_id
       LEFT JOIN task_status ts ON ts.task_id = t.id AND ts.user_id = ?
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY t.due_at ASC, t.id ASC`
    )
    .all(...params);
}

export function listSubjects(db, user) {
  if (user.role === 'admin') {
    return db
      .prepare(
        `SELECT DISTINCT subject
         FROM tasks
         WHERE subject IS NOT NULL AND subject != ''
         ORDER BY subject`
      )
      .all()
      .map((row) => row.subject);
  }

  return db
    .prepare(
      `SELECT DISTINCT subject
       FROM tasks
       WHERE class_id = ? AND subject IS NOT NULL AND subject != ''
       ORDER BY subject`
    )
    .all(user.class_id)
    .map((row) => row.subject);
}

export function listTaskRecap(db, user) {
  const taskRows =
    user.role === 'admin'
      ? db.prepare('SELECT * FROM tasks ORDER BY due_at ASC, id ASC').all()
      : db
          .prepare('SELECT * FROM tasks WHERE class_id = ? ORDER BY due_at ASC, id ASC')
          .all(user.class_id);

  const studentRows =
    user.role === 'admin'
      ? db
          .prepare("SELECT id, name FROM users WHERE role = 'student' ORDER BY name")
          .all()
      : db
          .prepare(
            "SELECT id, name FROM users WHERE role = 'student' AND class_id = ? ORDER BY name"
          )
          .all(user.class_id);

  return taskRows.map((task) => ({
    ...task,
    students: studentRows.map((student) => {
      const status = db
        .prepare('SELECT status FROM task_status WHERE task_id = ? AND user_id = ?')
        .get(task.id, student.id);
      return { ...student, status: status?.status ?? 'pending' };
    }),
  }));
}
