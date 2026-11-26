import { randomUUID } from 'node:crypto';
import { timestamp } from '../credentials.js';
import { activeEntries, requireValue, validateCollection } from '../rules.js';

export function ordersController(store, { restaurantFor, business, findOwned }) {
  return {
    placeOrder: async (req,res) => {
      const r=restaurantFor(req.params.id);
      const {items,collectionTime,idempotencyKey}=req.body;
      requireValue(typeof idempotencyKey==='string'&&idempotencyKey.length>=8&&idempotencyKey.length<=128,'A submission reference is required.');
      const previous=store.data.orders.find(o=>o.customerId===req.actor.id&&o.idempotencyKey===idempotencyKey);
      if(previous) {requireValue(previous.restaurantId===r.id,'Submission reference belongs to another restaurant.',409);return res.json(previous);}
      requireValue(Array.isArray(items)&&items.length>0&&items.length<=50,'Choose at least one item.');
      validateCollection(r,collectionTime);
      const ids=new Set();
      const lines=items.map(line=>{
        requireValue(line && typeof line === 'object', 'Enter valid order items.');
        const { itemId, quantity } = line;
        const item=store.data.menus[r.id].find(i=>i.id===itemId);
        requireValue(item?.available,'An item is unavailable. Refresh the menu.');
        requireValue(!ids.has(itemId),'Duplicate menu items are not allowed.'); ids.add(itemId);
        requireValue(Number.isInteger(quantity)&&quantity>0&&quantity<=99,'Quantities must be whole numbers between 1 and 99.');
        return {itemId,name:item.name,price:item.price,quantity,image:item.image};
      });
      const entry=activeEntries(store.data,r.id).find(e=>e.customerId===req.actor.id);
      const order={id:randomUUID(),idempotencyKey,customerId:req.actor.id,restaurantId:r.id,queueEntryId:entry?.id??null,items:lines,total:Math.round(lines.reduce((s,i)=>s+i.price*i.quantity,0)*100)/100,collectionTime,status:'Pending',createdAt:timestamp(),updatedAt:timestamp()};
      await store.transaction(d=>d.orders.push(order));res.status(201).json(order);
    },
    updateOrder: async (req,res)=>{
      const o=findOwned(store.data.orders,req.params.id,req);business(req,o.restaurantId,false,true);
      requireValue(req.actor.role !== 'kitchen' || req.body.status !== 'Completed','Front-of-house staff complete collections.',403);
      const next={Pending:'Preparing',Preparing:'Ready',Ready:'Completed'};
      requireValue(Boolean(next[o.status]) && next[o.status]===req.body.status,'Orders must progress Pending → Preparing → Ready → Completed.',422);
      await store.transaction(()=>{o.status=req.body.status;o.updatedAt=timestamp();});res.json(o);
    },
  };
}
