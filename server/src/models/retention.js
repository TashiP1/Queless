export function anonymizeExpiredActivity(store, now = Date.now()) {
  const cutoff = now - 90 * 86400000;
  const oldEntry = entry => entry.status !== 'Waiting' && entry.customerId && Date.parse(entry.completedAt) < cutoff;
  const oldOrder = order => order.status === 'Completed' && order.customerId && Date.parse(order.updatedAt) < cutoff;
  const expired = credential => Date.parse(credential.expiresAt) <= now;
  const data = store.data;
  if (!data.entries.some(oldEntry) && !data.orders.some(oldOrder) &&
      !data.sessions.some(expired) && !data.qrReceipts.some(expired)) return;

  return store.transaction(state => {
    for (const entry of state.entries.filter(oldEntry)) {
      Object.assign(entry, { customerId: null, requestId: null, name: 'Anonymous' });
    }
    for (const order of state.orders.filter(oldOrder)) {
      Object.assign(order, { customerId: null, idempotencyKey: null });
    }
    state.sessions = state.sessions.filter(session => !expired(session));
    state.qrReceipts = state.qrReceipts.filter(receipt => !expired(receipt));
  });
}
