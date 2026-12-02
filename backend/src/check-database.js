import pg from 'pg';
import { postgresOptions } from './models/postgres.js';

const { DATABASE_URL } = process.env;
if (!DATABASE_URL) {
  console.error('Set DATABASE_URL in backend/.env before checking PostgreSQL.');
  process.exitCode = 1;
} else {
  let options;
  try {
    options = postgresOptions(DATABASE_URL);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }

  if (options) {
    const client = new pg.Client({ ...options, query_timeout: 10000 });
    try {
      await client.connect();
      const { rows: [status] } = await client.query(
        `SELECT current_user AS role,
          (SELECT count(*)::int FROM pg_tables WHERE schemaname = 'queueless') AS tables`,
      );
      if (status.role !== 'queueless_app' || status.tables === 0) {
        console.error('QueueLess needs the queueless_app login and queueless schema. See the database restore steps in README.md.');
        process.exitCode = 1;
      } else {
        await client.query('SELECT 1 FROM queueless.restaurants LIMIT 1');
        await client.query('SELECT 1 FROM queueless.login_attempts LIMIT 1');
        console.log(`PostgreSQL connection OK. Schema: queueless (${status.tables} tables).`);
      }
    } catch (error) {
      const code = typeof error.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? ` (${error.code})` : '';
      console.error(`Could not connect to PostgreSQL${code}. Check DATABASE_URL, network access, and SSL settings.`);
      process.exitCode = 1;
    } finally {
      await client.end();
    }
  }
}
