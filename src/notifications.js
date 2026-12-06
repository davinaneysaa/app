import fs from 'node:fs';
import path from 'node:path';

export function createMemoryEmailSink() {
  const messages = [];

  return {
    messages,
    async send(message) {
      messages.push({ ...message, sentAt: new Date().toISOString() });
    },
  };
}

export function createFileEmailSink(filePath = 'data/mail.log') {
  return {
    async send(message) {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.appendFileSync(
        filePath,
        `${JSON.stringify({ ...message, sentAt: new Date().toISOString() })}\n`
      );
    },
  };
}

export function createNotifier(db, emailSink) {
  const insertNotification = db.prepare(
    `INSERT INTO notifications (user_id, type, payload) VALUES (?, ?, ?)`
  );

  const sendEmail = async (message) => {
    try {
      await emailSink.send(message);
    } catch (error) {
      console.error(`Gagal mengirim email: ${error.message}`);
    }
  };

  const notifyClassPost = ({
    classId,
    actorId,
    type,
    title,
    body,
    targetType,
    targetId,
  }) => {
    const recipients = db
      .prepare(
        `SELECT id, email FROM users
         WHERE class_id = ? AND id <> ?
         ORDER BY id`
      )
      .all(classId, actorId);

    for (const user of recipients) {
      insertNotification.run(
        user.id,
        type,
        JSON.stringify({ title, body, targetType, targetId, actorId })
      );
      void sendEmail({
        to: user.email,
        subject: title,
        text: body,
        type,
        targetType,
        targetId,
        actorId,
      });
    }
  };

  const notifyComment = ({
    targetAuthorId,
    commenterId,
    targetType,
    targetId,
    title,
    commentBody,
  }) => {
    if (!targetAuthorId || targetAuthorId === commenterId) return;

    const author = db.prepare('SELECT id, email FROM users WHERE id = ?').get(targetAuthorId);
    if (!author) return;

    const body = `Komentar baru pada ${title}: ${commentBody}`;
    insertNotification.run(
      targetAuthorId,
      'comment',
      JSON.stringify({
        title,
        body: commentBody,
        targetType,
        targetId,
        commenterId,
      })
    );
    void sendEmail({
      to: author.email,
      subject: `Komentar baru: ${title}`,
      text: body,
      type: 'comment',
      targetType,
      targetId,
      commenterId,
    });
  };

  return { notifyClassPost, notifyComment };
}

export function listNotifications(db, userId) {
  return db
    .prepare(
      `SELECT id, type, payload, read_at, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC`
    )
    .all(userId)
    .map((notification) => {
      let payload = {};
      try {
        payload = JSON.parse(notification.payload);
      } catch {
        payload = {};
      }
      return { ...notification, payload };
    });
}

export function unreadNotificationCount(db, userId) {
  return db
    .prepare(
      `SELECT COUNT(*) AS count FROM notifications
       WHERE user_id = ? AND read_at IS NULL`
    )
    .get(userId).count;
}

export function markAllNotificationsRead(db, userId) {
  db.prepare(
    `UPDATE notifications SET read_at = datetime('now')
     WHERE user_id = ? AND read_at IS NULL`
  ).run(userId);
}