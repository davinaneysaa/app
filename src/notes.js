const TITLE_MAX = 120;
const BODY_MAX = 5000;

function normalizeNoteInput(input) {
  return {
    title: String(input.title ?? '').trim(),
    body: String(input.body ?? '').trim(),
    shared_to_forum:
      input.shared_to_forum === '1' ||
      input.shared_to_forum === 'on' ||
      input.shared_to_forum === 1 ||
      input.shared_to_forum === true,
  };
}

function validateNoteInput(input) {
  const values = normalizeNoteInput(input);
  const errors = {};

  if (values.title.length < 2 || values.title.length > TITLE_MAX) {
    errors.title = 'Judul wajib diisi (2-120 karakter).';
  }

  if (values.body.length > BODY_MAX) {
    errors.body = 'Isi catatan maksimal 5000 karakter.';
  }

  return { values, errors };
}

export function getNote(db, noteId) {
  return db
    .prepare(
      `SELECT n.*, u.name AS owner_name, u.role AS owner_role,
              u.class_id AS owner_class_id, c.name AS class_name
       FROM notes n
       JOIN users u ON u.id = n.owner_id
       LEFT JOIN classes c ON c.id = u.class_id
       WHERE n.id = ?`
    )
    .get(noteId) ?? null;
}

export function listNotesForUser(db, user) {
  if (user.role === 'admin') {
    return db
      .prepare(
        `SELECT n.*, u.name AS owner_name, u.role AS owner_role,
                u.class_id AS owner_class_id, c.name AS class_name
         FROM notes n
         JOIN users u ON u.id = n.owner_id
         LEFT JOIN classes c ON c.id = u.class_id
         WHERE n.shared_to_forum = 1
         ORDER BY n.created_at DESC, n.id DESC`
      )
      .all();
  }

  return db
    .prepare(
      `SELECT n.*, u.name AS owner_name, u.role AS owner_role,
              u.class_id AS owner_class_id, c.name AS class_name
       FROM notes n
       JOIN users u ON u.id = n.owner_id
       LEFT JOIN classes c ON c.id = u.class_id
       WHERE n.owner_id = ? OR (n.shared_to_forum = 1 AND u.class_id = ?)
       ORDER BY n.created_at DESC, n.id DESC`
    )
    .all(user.id, user.class_id);
}

export function canViewNote(user, note) {
  if (!note) return false;
  if (note.owner_id === user.id) return true;
  if (user.role === 'admin') return note.shared_to_forum === 1;
  return note.shared_to_forum === 1 && note.owner_class_id === user.class_id;
}

export function canEditNote(user, note) {
  return Boolean(note) && note.owner_id === user.id;
}

export function canCommentOnNote(user, note) {
  if (!canViewNote(user, note)) return false;
  if (user.role === 'admin') return note.shared_to_forum === 1;
  if (user.role === 'teacher') {
    return note.shared_to_forum === 1 && note.owner_class_id === user.class_id;
  }
  return note.owner_class_id === user.class_id;
}

export function createNote(db, user, input) {
  if (user.role === 'admin') {
    return { ok: false, status: 403, errors: {}, values: normalizeNoteInput(input) };
  }

  const { values, errors } = validateNoteInput(input);
  if (Object.keys(errors).length > 0) {
    return { ok: false, status: 400, errors, values };
  }

  const sharedToForum = user.role === 'teacher' ? 1 : values.shared_to_forum ? 1 : 0;
  const info = db
    .prepare(
      `INSERT INTO notes (owner_id, title, body, shared_to_forum)
       VALUES (?, ?, ?, ?)`
    )
    .run(user.id, values.title, values.body, sharedToForum);

  return { ok: true, noteId: Number(info.lastInsertRowid), sharedToForum };
}

export function updateNote(db, user, noteId, input) {
  const note = getNote(db, noteId);

  if (!note) return { ok: false, status: 404, errors: {}, values: normalizeNoteInput(input) };
  if (!canEditNote(user, note)) {
    return { ok: false, status: 403, errors: {}, values: normalizeNoteInput(input) };
  }

  const { values, errors } = validateNoteInput(input);
  if (Object.keys(errors).length > 0) {
    return { ok: false, status: 400, errors, values };
  }

  const sharedToForum = user.role === 'teacher' ? 1 : values.shared_to_forum ? 1 : 0;
  db.prepare(
    `UPDATE notes
     SET title = ?, body = ?, shared_to_forum = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(values.title, values.body, sharedToForum, noteId);

  return {
    ok: true,
    noteId,
    wasShared: note.shared_to_forum === 1,
    isShared: sharedToForum === 1,
    sharedChanged: note.shared_to_forum !== sharedToForum,
  };
}

export function deleteNote(db, user, noteId) {
  const note = getNote(db, noteId);

  if (!note) return { ok: false, status: 404 };
  if (!canEditNote(user, note)) return { ok: false, status: 403 };

  db.prepare('DELETE FROM comments WHERE target_type = ? AND target_id = ?').run(
    'note',
    noteId
  );
  db.prepare('DELETE FROM notes WHERE id = ?').run(noteId);
  return { ok: true };
}