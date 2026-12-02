import { QueryTypes } from 'sequelize';
import { createSequelize } from './sequelize.js';

class DatabaseStore {
  constructor(db, transaction) {
    this.db = db;
    this.options = { transaction, raw: true };
  }

  find(table, where, options) {
    return this.db.models[table].findOne({ ...this.options, where, ...options });
  }

  list(table, where, options) {
    return this.db.models[table].findAll({ ...this.options, where, ...options });
  }

  count(table, where) {
    return this.db.models[table].count({ ...this.options, where });
  }

  insert(table, values) {
    return this.db.models[table].create(values, { ...this.options, returning: false });
  }

  insertMany(table, values) {
    return this.db.models[table].bulkCreate(values, { ...this.options, returning: false });
  }

  update(table, where, values) {
    return this.db.models[table].update(values, { ...this.options, where });
  }

  remove(table, where) {
    return this.db.models[table].destroy({ ...this.options, where });
  }

  async reserveLoginAttempt(key, attemptId, limit, windowSeconds) {
    const model = this.db.models.loginAttempts;
    const table = this.db.getQueryInterface().queryGenerator.quoteTable(model.getTableName());
    const [result] = await this.db.query(
      `INSERT INTO ${table} AS bucket (key, attempt_id, attempts, expires_at)
       VALUES ($1, $2, 1, statement_timestamp() + make_interval(secs => $4))
       ON CONFLICT (key) DO UPDATE SET
         attempt_id = EXCLUDED.attempt_id,
         attempts = CASE WHEN bucket.expires_at <= statement_timestamp() THEN 1
                         ELSE LEAST(bucket.attempts + 1, $3::int + 1) END,
         expires_at = CASE WHEN bucket.expires_at <= statement_timestamp() THEN EXCLUDED.expires_at
                           ELSE bucket.expires_at END
       RETURNING attempts <= $3 AS allowed,
         GREATEST(1, CEIL(EXTRACT(EPOCH FROM expires_at - statement_timestamp())))::int AS "retryAfter"`,
      { ...this.options, bind: [key, attemptId, limit, windowSeconds], type: QueryTypes.SELECT },
    );
    return result;
  }

  transaction(work) {
    return this.db.transaction(transaction => work(new DatabaseStore(this.db, transaction)));
  }

  close() {
    return this.db.close();
  }
}

export async function openDatabase({ connectionString = process.env.DATABASE_URL } = {}) {
  if (!connectionString) throw new Error('Set the queueless_app DATABASE_URL in backend/.env. See README.md for database restore steps.');
  return openPostgresStore(connectionString, { expectedRole: 'queueless_app' });
}

export async function openPostgresStore(connectionString, { schema = 'queueless', expectedRole } = {}) {
  const store = new DatabaseStore(createSequelize(connectionString, schema));
  try {
    const [identity] = await store.db.query('SELECT current_user AS role', { type: QueryTypes.SELECT });
    if (expectedRole && identity.role !== expectedRole) throw new Error('Set DATABASE_URL to the queueless_app login.');
    await store.find('restaurants', {}, { attributes: ['id'] });
    return store;
  } catch (error) {
    await store.close();
    throw error;
  }
}
