const MAX_BODY = 2000;

export function listComments(db, targetType, targetId) {
  return db
    .prepare(
      `SELECT c.*, u.name AS author_name
       FROM comments c
       JOIN users u ON u.id = c.author_id
       WHERE c.target_type = ? AND c.target_id = ?
       ORDER BY c.created_at ASC, c.id ASC`
    )
    .all(targetType, targetId);
}

export function addComment(db, { targetType, targetId, authorId, body }) {
  const text = String(body ?? '').trim();

  if (text.length < 1 || text.length > MAX_BODY) {
    return {
      ok: false,
      status: 400,
      errors: { body: 'Komentar wajib diisi (maksimal 2000 karakter).' },
    };
  }

  const info = db
    .prepare(
      `INSERT INTO comments (target_type, target_id, author_id, body)
       VALUES (?, ?, ?, ?)`
    )
    .run(targetType, targetId, authorId, text);

  return { ok: true, commentId: Number(info.lastInsertRowid) };
}

export function deleteCommentsForTarget(db, targetType, targetId) {
  db.prepare('DELETE FROM comments WHERE target_type = ? AND target_id = ?').run(
    targetType,
    targetId
  );
}