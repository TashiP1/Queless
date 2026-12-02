import { once } from 'node:events';
import { createApp } from './app.js';
import { openDatabase } from './models/database.js';
import { anonymizeExpiredActivity } from './models/retention.js';

const port = Number(process.env.PORT ?? 3001);
const store = await openDatabase();
const retain = () => anonymizeExpiredActivity(store);
let server;
try {
  await retain();
  server = createApp(store).listen(port, process.env.HOST ?? '0.0.0.0');
  await once(server, 'listening');
} catch (error) {
  await store.close();
  if (error.code !== 'EADDRINUSE') throw error;
  console.error(`QueueLess API port ${port} is already in use.`);
  process.exitCode = 1;
}

if (server?.listening) {
  console.log(`QueueLess API ready at http://localhost:${port}/api`);
  const retention = setInterval(() => retain().catch(() => console.error('QueueLess retention job failed.')), 86400000);
  retention.unref();

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      clearInterval(retention);
      server.close(async () => { await store.close(); });
    });
  }
}
