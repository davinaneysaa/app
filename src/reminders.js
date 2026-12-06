const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const TWO_MINUTES_MS = 2 * 60 * 1000;

function parseWibDateTime(value) {
  if (value instanceof Date) return value;
  if (typeof value !== 'string' || value === '') return null;

  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)
    ? `${value}+07:00`
    : value;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseCreatedAt(value) {
  if (value instanceof Date) return value;
  if (typeof value !== 'string' || value === '') return null;

  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    const date = new Date(`${value.replace(' ', 'T')}Z`);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  return parseWibDateTime(value);
}

function wibParts(date) {
  const shifted = new Date(date.getTime() + WIB_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function wibDateKey(date) {
  const { year, month, day } = wibParts(date);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function addDaysKey(dateKey, days) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(
    shifted.getUTCDate()
  ).padStart(2, '0')}`;
}

function wibDateTime(year, month, day, hour = 0, minute = 0, second = 0) {
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second) - WIB_OFFSET_MS);
}

function slot(key, time, label) {
  return { key, time: time.toISOString(), label };
}

export function getReminderSlots({
  dueAt,
  createdAt = null,
  status = 'pending',
  presentationMode = false,
  now = null,
}) {
  if (status === 'done') return [];

  const due = parseWibDateTime(dueAt);
  if (!due) return [];

  const created = parseCreatedAt(createdAt);
  const slots = [];

  if (presentationMode) {
    slots.push(slot('h-1', new Date(due.getTime() - TWO_MINUTES_MS), 'H-1 (mode presentasi)'));
    slots.push(slot('h+1-1', new Date(due.getTime() + 60 * 1000), 'H+1 1 (mode presentasi)'));
    slots.push(slot('h+1-2', new Date(due.getTime() + 2 * 60 * 1000), 'H+1 2 (mode presentasi)'));
    slots.push(slot('h+1-3', new Date(due.getTime() + 3 * 60 * 1000), 'H+1 3 (mode presentasi)'));
    return slots.sort((left, right) => left.time.localeCompare(right.time));
  }

  const dueKey = wibDateKey(due);
  const earliestKey = addDaysKey(dueKey, -30);
  const createdKey = created ? wibDateKey(created) : earliestKey;
  const startDate = createdKey > earliestKey ? createdKey : earliestKey;
  const lastDailyKey = addDaysKey(dueKey, -1);

  for (let key = startDate; key <= lastDailyKey; key = addDaysKey(key, 1)) {
    const [year, month, day] = key.split('-').map(Number);
    const time = wibDateTime(year, month, day, 9, 0, 0);
    if (created && time < created.getTime()) continue;
    slots.push(slot(`daily-${key}`, time, `Pengingat harian ${key} 09:00 WIB`));
  }

  slots.push(slot('h+1-1', new Date(due.getTime() + HOUR_MS), 'H+1 1'));
  slots.push(slot('h+1-2', new Date(due.getTime() + 6 * HOUR_MS), 'H+1 2'));
  slots.push(slot('h+1-3', new Date(due.getTime() + 12 * HOUR_MS), 'H+1 3'));

  if (now && created) {
    const nowTime = new Date(now).getTime();
    if (
      due.getTime() - created.getTime() < 24 * HOUR_MS &&
      due.getTime() > nowTime
    ) {
      slots.push(
        slot('catch-up', new Date(Math.max(created.getTime(), nowTime)), 'Tenggat dekat')
      );
    }
  }

  return slots.sort((left, right) => left.time.localeCompare(right.time));
}

export function getDueReminderSlots(args) {
  const nowTime = new Date(args.now ?? Date.now()).getTime();
  const created = parseCreatedAt(args.createdAt);
  const createdTime = created ? created.getTime() : -Infinity;

  const slots = getReminderSlots(args)
    .filter((reminder) => {
      const time = new Date(reminder.time).getTime();
      return time <= nowTime && time >= createdTime;
    })
    .filter((reminder, index, all) => {
      if (!reminder.key.startsWith('daily-')) return true;

      const daily = all.filter((item) => item.key.startsWith('daily-'));
      return daily.at(-1)?.key === reminder.key;
    });

  return slots;
}

export async function runReminderTick({
  db,
  emailSink,
  now = new Date(),
  presentationMode = false,
  limit = 200,
}) {
  const nowDate = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(nowDate.getTime())) {
    throw new Error('Waktu tidak valid');
  }

  const rows = db
    .prepare(
      `SELECT t.id, t.title, t.subject, t.due_at, t.created_at,
              u.id AS user_id, u.email, u.name,
              COALESCE(ts.status, 'pending') AS status
       FROM tasks t
       JOIN users u ON u.class_id = t.class_id AND u.role = 'student'
       LEFT JOIN task_status ts ON ts.task_id = t.id AND ts.user_id = u.id
       WHERE COALESCE(ts.status, 'pending') = 'pending'
       ORDER BY t.due_at ASC, u.id ASC
       LIMIT ?`
    )
    .all(limit);

  const insertReminder = db.prepare(
    `INSERT INTO reminders (task_id, user_id, bucket, send_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(task_id, user_id, bucket) DO NOTHING`
  );
  const markSent = db.prepare(
    `UPDATE reminders SET sent_at = ?
     WHERE task_id = ? AND user_id = ? AND bucket = ?`
  );
  const removeReminder = db.prepare(
    `DELETE FROM reminders
     WHERE task_id = ? AND user_id = ? AND bucket = ?`
  );

  let sent = 0;

  for (const row of rows) {
    const reminders = getDueReminderSlots({
      dueAt: row.due_at,
      createdAt: row.created_at,
      status: row.status,
      now: nowDate,
      presentationMode,
    });

    for (const reminder of reminders) {
      const info = insertReminder.run(row.id, row.user_id, reminder.key, reminder.time);
      if (info.changes === 0) continue;

      try {
        await emailSink.send({
          to: row.email,
          subject: `Pengingat tugas: ${row.title}`,
          text: `Tugas: ${row.title}\nMata pelajaran: ${row.subject}\nTenggat: ${row.due_at} WIB\nSelesaikan sebelum tenggat.`,
          type: 'reminder',
          taskId: row.id,
          userId: row.user_id,
          bucket: reminder.key,
        });
        markSent.run(nowDate.toISOString(), row.id, row.user_id, reminder.key);
        sent += 1;
      } catch (error) {
        removeReminder.run(row.id, row.user_id, reminder.key);
        console.error(`Gagal mengirim pengingat: ${error.message}`);
      }
    }
  }

  return { sent };
}

export function startReminderScheduler({
  db,
  emailSink,
  intervalMs = 60_000,
  presentationMode = false,
  now = () => new Date(),
}) {
  let stopped = false;

  const run = async () => {
    if (stopped) return;
    try {
      await runReminderTick({ db, emailSink, now: now(), presentationMode });
    } catch (error) {
      console.error(`Scheduler pengingat gagal: ${error.message}`);
    }
  };

  run();
  const timer = setInterval(run, intervalMs);

  return () => {
    stopped = true;
    clearInterval(timer);
  };
}