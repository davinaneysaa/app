import { openDatabase, migrate } from '../src/db.js';
import { seedDemo } from '../src/seed.js';
import { createPresentationDemo } from '../src/presentation.js';
import { createServer } from '../src/app.js';
import { createFileEmailSink } from '../src/notifications.js';
import { startReminderScheduler } from '../src/reminders.js';

const dbPath = process.env.DATABASE_PATH || 'data/presentation.db';
const port = Number(process.env.PORT || 3100);
const db = openDatabase(dbPath);

migrate(db);
seedDemo(db);
const demo = createPresentationDemo(db);

const emailSink = createFileEmailSink('data/presentation-mail.log');
const server = createServer({ db, emailSink });
const stopReminders = startReminderScheduler({
  db,
  emailSink,
  intervalMs: 1000,
  presentationMode: true,
});

const teacher = db.prepare("SELECT * FROM users WHERE role = 'teacher' LIMIT 1").get();
const admin = db.prepare("SELECT * FROM users WHERE username = 'admin'").get();

server.listen(port, '127.0.0.1', () => {
  console.log('Presentasi siap');
  console.log(`  Aplikasi : http://localhost:${port}`);
  console.log(`  Database : ${dbPath}`);
  console.log(`  Siswa    : NIS ${demo.student.nis} / siswa123`);
  console.log(`  Guru     : NIP ${teacher.nis} / guru123`);
  console.log(`  Admin    : ${admin.username} / admin123`);
  console.log(`  Tugas    : #${demo.taskId} (tenggat ${demo.dueAt} WIB)`);
  console.log('  Mode     : jendela pengingat presentasi (H-1 2 menit, H+1 1/2/3 menit)');
  console.log('  Tekan Ctrl+C untuk menghentikan.');
});

server.on('error', (error) => {
  console.error(`Gagal menjalankan presentasi: ${error.message}`);
  db.close();
  process.exit(1);
});

const shutdown = () => {
  stopReminders();
  server.close(() => {
    db.close();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);