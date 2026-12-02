import { randomUUID } from 'node:crypto';
import { Op } from 'sequelize';
import { digest, newToken, timestamp } from '../credentials.js';
import { listWaiting, viewEntry } from '../models/queries.js';
import { activeEntries, requireValue } from '../rules.js';

export function queueController(store, { restaurantFor }) {
  return {
    verifyQr: async (req, res) => {
      const receipt = await store.transaction(async tx => {
        const r = await restaurantFor(req.params.id, tx);
        const { code } = req.body;
        const submitted = typeof code === 'string' ? code.trim() : '';
        const normalized = /^[a-z0-9]{6}$/i.test(submitted) ? submitted.toUpperCase() : submitted;
        requireValue(submitted && digest(normalized) === r.qrDigest && Date.parse(r.qrExpires) > Date.now(),
          'This code is invalid or expired for this restaurant. Ask staff for the current code.', 403);
        const proof = { id: newToken(), customerId: req.actor.id, restaurantId: r.id, expiresAt: new Date(Date.now() + 10 * 60000).toISOString() };
        await tx.insert('qrReceipts', proof);
        return proof;
      });
      res.json({ receipt: receipt.id, expiresAt: receipt.expiresAt });
    },
    joinQueue: async (req, res) => {
      const result = await store.transaction(async tx => {
        const r = await restaurantFor(req.params.id, tx);
        const { receipt, name, partySize, requestId: providedRequestId } = req.body;
        const owner = { restaurantId: r.id, customerId: req.actor.id };
        requireValue(typeof receipt === 'string', 'Scan the code at this restaurant.', 403);
        const proof = await tx.find('qrReceipts', { ...owner, id: receipt, expiresAt: { [Op.gt]: timestamp() } });
        requireValue(proof, 'Scan the code at this restaurant.', 403);
        requireValue(r.accepting, 'Queue unavailable.', 409);

        const requestId = providedRequestId ?? receipt;
        requireValue(typeof requestId === 'string' && requestId.length >= 8 && requestId.length <= 128, 'A valid submission reference is required.');
        const prior = await tx.find('entries', { ...owner, requestId });
        const entries = await listWaiting(tx, r.id);
        const waiting = activeEntries({ entries }, r.id);
        const existing = prior ?? waiting.find(entry => entry.customerId === req.actor.id);
        if (existing) return { status: 200, entry: await viewEntry(tx, r, existing, waiting) };

        requireValue(typeof name === 'string' && name.trim().length >= 1 && name.trim().length <= 60, 'Enter a name of up to 60 characters.');
        requireValue(Number.isInteger(partySize) && partySize >= 1 && partySize <= 20, 'Party size must be between 1 and 20.');
        const rank = (waiting.at(-1)?.rank ?? 0) + 1;
        const entry = { id: randomUUID(), requestId, ...owner, name: name.trim(), partySize, status: 'Waiting', joinedAt: timestamp(), rank };
        await tx.insert('entries', entry);
        await tx.update('orders', { ...owner, queueEntryId: null, status: { [Op.ne]: 'Completed' } }, { queueEntryId: entry.id });
        return { status: 201, entry: await viewEntry(tx, r, entry, [...waiting, entry]) };
      });
      res.status(result.status).json(result.entry);
    },
  };
}
