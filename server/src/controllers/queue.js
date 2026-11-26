import { randomUUID } from 'node:crypto';
import { digest, newToken, timestamp } from '../credentials.js';
import { activeEntries, entryView, requireValue } from '../rules.js';

export function queueController(store, { restaurantFor }) {
  return {
    verifyQr: async (req,res) => {
      const r=restaurantFor(req.params.id);
      const { code } = req.body;
      requireValue(typeof code === 'string' && digest(code) === (r.qrDigest ?? digest(r.qrCode)) && Date.parse(r.qrExpires)>Date.now(),'Scan the code at this restaurant.',403);
      const receipt={id:newToken(),customerId:req.actor.id,restaurantId:r.id,expiresAt:new Date(Date.now()+10*60000).toISOString()};
      await store.transaction(d=>{d.qrReceipts=d.qrReceipts.filter(q=>Date.parse(q.expiresAt)>Date.now());d.qrReceipts.push(receipt);});
      res.json({receipt:receipt.id,expiresAt:receipt.expiresAt});
    },
    joinQueue: async (req,res) => {
      const r=restaurantFor(req.params.id);
      const {receipt,name,partySize,requestId: providedRequestId}=req.body;
      // Validate QR access before checking availability, per UC-01.
      const proof=store.data.qrReceipts.find(q=>q.id===receipt&&q.customerId===req.actor.id&&q.restaurantId===r.id&&Date.parse(q.expiresAt)>Date.now());
      requireValue(proof,'Scan the code at this restaurant.',403);
      requireValue(r.accepting,'Queue unavailable.',409);
      const requestId = providedRequestId ?? receipt;
      requireValue(typeof requestId === 'string' && requestId.length >= 8 && requestId.length <= 128, 'A valid submission reference is required.');
      const prior = store.data.entries.find(e => e.restaurantId === r.id && e.customerId === req.actor.id && e.requestId === requestId);
      const waiting = activeEntries(store.data,r.id);
      const existing = prior ?? waiting.find(e => e.customerId === req.actor.id);
      if (existing) return res.json(entryView(store.data, existing));
      requireValue(typeof name==='string'&&name.trim().length>=1&&name.trim().length<=60,'Enter a name of up to 60 characters.');
      requireValue(Number.isInteger(partySize)&&partySize>=1&&partySize<=20,'Party size must be between 1 and 20.');
      const rank = (waiting.at(-1)?.rank ?? 0) + 1;
      const entry={id:randomUUID(),requestId,customerId:req.actor.id,restaurantId:r.id,name:name.trim(),partySize,status:'Waiting',joinedAt:timestamp(),rank};
      await store.transaction(d=>{d.entries.push(entry);d.orders.filter(o=>o.customerId===req.actor.id&&o.restaurantId===r.id&&!o.queueEntryId&&o.status!=='Completed').forEach(o=>o.queueEntryId=entry.id);});
      res.status(201).json(entryView(store.data,entry));
    },
  };
}
