import { createHash, randomBytes, randomInt, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const deriveKey = promisify(scrypt);

export const newToken = () => randomBytes(32).toString('hex');
const restaurantCodeAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newRestaurantCode = () => Array.from({ length: 6 }, () =>
  restaurantCodeAlphabet[randomInt(restaurantCodeAlphabet.length)]).join('');
export const digest = value => createHash('sha256').update(value).digest('hex');
export const timestamp = () => new Date().toISOString();

export function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${(await deriveKey(password, salt, 64)).toString('hex')}`;
}

export async function checkPassword(password, hash) {
  const [salt, digest] = hash.split(':');
  return timingSafeEqual(await deriveKey(password, salt, 64), Buffer.from(digest, 'hex'));
}
