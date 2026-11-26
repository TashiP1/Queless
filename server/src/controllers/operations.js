import { randomUUID } from 'node:crypto';
import { timestamp } from '../credentials.js';
import { activeEntries, entryView, publicRestaurant, queueViews, requireValue } from '../rules.js';

export function operationsController(store, { restaurantFor, business, findOwned }) {
  return {
    dashboard: (req,res)=>{
      business(req,req.params.id,false,true); const r=restaurantFor(req.params.id);
      const kitchen = req.actor.role === 'kitchen';
      const entries = kitchen ? [] : queueViews(store.data,r);
      const orders = store.data.orders.filter(o => o.restaurantId === r.id);
      res.json({
        restaurant:publicRestaurant(store.data,r), entries,
        orders: orders.map(({ customerId, idempotencyKey, ...order }) => order), serverTime:timestamp(),
      });
    },
    updateEntry: async (req,res)=>{
      const e=findOwned(store.data.entries,req.params.id,req);business(req,e.restaurantId);
      requireValue(e.status==='Waiting'&&['Served','Absent'].includes(req.body.status),'Only waiting entries can be marked Served or Absent.');
      if(req.body.status==='Served') requireValue(Number.isFinite(req.body.serviceMinutes)&&req.body.serviceMinutes>0&&req.body.serviceMinutes<=240,'Enter a service duration between 0 and 240 minutes.');
      await store.transaction(d=>{
        e.status=req.body.status;
        e.completedAt=timestamp();
        if(e.status==='Served') d.services.push({
          id:randomUUID(), entryId:e.id, staffId:req.actor.id, restaurantId:e.restaurantId,
          minutes:req.body.serviceMinutes,completedAt:e.completedAt,
        });
      });
      res.json(entryView(store.data,e));
    },
    moveEntry: async (req, res) => {
      const entry = findOwned(store.data.entries, req.params.id, req);
      business(req, entry.restaurantId);
      const waiting = activeEntries(store.data, entry.restaurantId);
      const source = waiting.findIndex(item => item.id === entry.id);
      const { position } = req.body;
      requireValue(source >= 0, 'Only waiting entries can be moved.', 409);
      requireValue(Number.isInteger(position) && position >= 1 && position <= waiting.length, 'Choose an active queue position.');
      waiting.splice(source, 1);
      waiting.splice(position - 1, 0, entry);
      await store.transaction(() => { waiting.forEach((item, index) => { item.rank = index + 1; }); });
      res.json(entryView(store.data, entry));
    },
  };
}
