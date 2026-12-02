import { Op } from 'sequelize';

export function anonymizeExpiredActivity(store, now = Date.now()) {
  const cutoff = new Date(now - 90 * 86400000).toISOString();
  const expired = { expiresAt: { [Op.lte]: new Date(now).toISOString() } };
  return store.transaction(async tx => {
    await tx.update('entries', {
      status: { [Op.ne]: 'Waiting' }, customerId: { [Op.ne]: null }, completedAt: { [Op.lt]: cutoff },
    }, { customerId: null, requestId: null, name: 'Anonymous' });
    await tx.update('orders', {
      status: 'Completed', customerId: { [Op.ne]: null }, updatedAt: { [Op.lt]: cutoff },
    }, { customerId: null, idempotencyKey: null });
    await tx.remove('sessions', expired);
    await tx.remove('qrReceipts', expired);
    await tx.remove('loginAttempts', expired);
  });
}
