import { createHash, randomBytes } from 'node:crypto';

export const newToken = () => randomBytes(32).toString('hex');
export const digest = value => createHash('sha256').update(value).digest('hex');
export const timestamp = () => new Date().toISOString();
