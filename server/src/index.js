import { createApp } from './app.js';
import { openDatabase } from './models/database.js';
import { anonymizeExpiredActivity } from './models/retention.js';

const port = Number(process.env.PORT ?? 3001);
const store = await openDatabase();
const retain = () => store.run(() => anonymizeExpiredActivity(store));
await retain();
const retention = setInterval(() => retain().catch(() => console.error('QueueLess retention job failed.')), 86400000);
retention.unref();

const server = createApp(store).listen(port, process.env.HOST ?? '0.0.0.0', () => {
  console.log(`QueueLess API ready at http://localhost:${port}/api`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    clearInterval(retention);
    server.close(async () => { await store.close(); });
  });
}
