export const config = {
  port: Number(process.env.PORT || 3000),
  databasePath: process.env.DATABASE_PATH || 'data/app.db',
  presentationMode: process.env.REMINDER_PRESENTATION === '1',
  reminderIntervalMs: Number(process.env.REMINDER_INTERVAL_MS || 60_000),
};
