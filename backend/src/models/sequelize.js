import pgConnectionString from 'pg-connection-string';
import { Sequelize } from 'sequelize';
import { postgresOptions } from './postgres.js';
import { defineModels } from './schema.js';

export function createSequelize(connectionString, schema = 'queueless') {
  const { connectionString: url, connectionTimeoutMillis } = postgresOptions(connectionString);
  const { database, user, password, host, port, ssl } = pgConnectionString.parse(url);
  const sequelize = new Sequelize(database, user, password, {
    dialect: 'postgres',
    host,
    port: port ? Number(port) : 5432,
    dialectOptions: { ssl, connectionTimeoutMillis },
    logging: false,
  });
  defineModels(sequelize, schema);
  return sequelize;
}
