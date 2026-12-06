import { createServer } from './app.js';
import { createFileEmailSink } from './notifications.js';
import { startReminderScheduler } from './reminders.js';
import { config } from './config.js';
import { migrate, openDatabase } from './db.js';

const db = openDatabase(config.databasePath);
migrate(db);

const emailSink = createFileEmailSink();
const server = createServer({ db, emailSink });
const stopReminders = startReminderScheduler({
  db,
  emailSink,
  intervalMs: config.reminderIntervalMs,
  presentationMode: config.presentationMode,
});

server.listen(config.port, () => {
  console.log(`Todo app listening on http://localhost:${config.port}`);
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
