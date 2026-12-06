import { createServer } from './app.js';
import { config } from './config.js';
import { migrate, openDatabase } from './db.js';

const db = openDatabase(config.databasePath);
migrate(db);

const server = createServer({ db });

server.listen(config.port, () => {
  console.log(`Todo app listening on http://localhost:${config.port}`);
});

const shutdown = () => {
  server.close(() => {
    db.close();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
