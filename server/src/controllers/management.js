import QRCode from 'qrcode';
import { digest, newToken } from '../credentials.js';
import { publicRestaurant, requireValue } from '../rules.js';

export function managementController(store, { restaurantFor, business }) {
  return {
    updateSettings: async (req,res)=>{
      business(req,req.params.id,true); const r=restaurantFor(req.params.id);
      const allowed=['capacity','accepting','open','close','defaultServiceMinutes'];
      requireValue(Object.keys(req.body).length>0&&Object.keys(req.body).every(k=>allowed.includes(k)),'Unknown setting.');
      const v={...r,...req.body};
      requireValue(Number.isInteger(v.capacity)&&v.capacity>=0&&v.capacity<=100,'Capacity must be a whole number from 0 to 100.');
      requireValue(typeof v.accepting==='boolean','Queue availability must be true or false.');
      requireValue(Number.isFinite(v.defaultServiceMinutes)&&v.defaultServiceMinutes>0&&v.defaultServiceMinutes<=240,'Default service time must be between 0 and 240 minutes.');
      requireValue([v.open,v.close].every(t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t))&&v.open<v.close,'Enter valid opening and closing hours.');
      await store.transaction(()=>Object.assign(r,req.body));res.json(publicRestaurant(store.data,r));
    },
    updateProduct: async (req,res)=>{
      business(req,req.params.id,true);restaurantFor(req.params.id);
      const item=store.data.menus[req.params.id].find(i=>i.id===req.params.itemId);requireValue(item,'Item not found.',404);
      requireValue(Object.keys(req.body).length>0&&Object.keys(req.body).every(k=>['name','price','available'].includes(k)),'Unknown product property.');
      const v={...item,...req.body};requireValue(typeof v.name==='string'&&v.name.trim().length>0&&v.name.length<=80&&Number.isFinite(v.price)&&v.price>=0&&v.price<=10000&&typeof v.available==='boolean','Enter a valid product name, price and availability.');
      await store.transaction(()=>Object.assign(item,req.body));res.json(item);
    },
    getQr: (req,res)=>{business(req,req.params.id,true);const r=restaurantFor(req.params.id);res.json({expiresAt:r.qrExpires});},
    rotateQr: async (req,res)=>{
      business(req,req.params.id,true);const r=restaurantFor(req.params.id);
      const code = newToken();
      const image = await QRCode.toDataURL(code, { width: 370, margin: 4 });
      await store.transaction(d=>{
        delete r.qrCode;
        r.qrDigest=digest(code);
        r.qrExpires=new Date(Date.now()+24*3600000).toISOString();
        d.qrReceipts=d.qrReceipts.filter(q=>q.restaurantId!==r.id);
      });
      res.json({code,image,expiresAt:r.qrExpires});
    },
    report: (req,res)=>{
      business(req,req.params.id,true);const r=restaurantFor(req.params.id);
      const start=req.query.start??'2000-01-01';const end=req.query.end??'2099-12-31';
      const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
      requireValue(validDate(start)&&validDate(end)&&start<=end,'Choose a valid date range with the start before the end.',422);
      const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: r.timezone, year: 'numeric', month: '2-digit', day: '2-digit' });
      const inRange = value => {
        const day = localDate.format(new Date(value));
        return day >= start && day <= end;
      };
      const entries=store.data.entries.filter(e=>e.restaurantId===r.id&&inRange(e.joinedAt));
      const orders=store.data.orders.filter(o=>o.restaurantId===r.id&&inRange(o.createdAt));
      const served=entries.filter(e=>e.status==='Served');
      const popular=Object.create(null);orders.forEach(o=>o.items.forEach(i=>popular[i.name]=(popular[i.name]??0)+i.quantity));
      const hours={};entries.forEach(e=>{const hour=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',timeZone:r.timezone}).format(new Date(e.joinedAt));hours[hour]=(hours[hour]??0)+1;});
      const historical=entries.length/Math.max(1,(Date.parse(end)-Date.parse(start))/86400000+1);
      const upcoming=store.data.orders.filter(o=>o.restaurantId===r.id&&o.status!=='Completed').length;
      res.json({empty:!entries.length&&!orders.length,customerCount:entries.length,orderCount:orders.length,averageWait:served.length?Math.round(served.reduce((s,e)=>s+(Date.parse(e.completedAt)-Date.parse(e.joinedAt))/60000,0)/served.length):null,popularItems:Object.entries(popular).map(([name,quantity])=>({name,quantity})).sort((a,b)=>b.quantity-a.quantity),peakPeriods:Object.entries(hours).map(([hour,count])=>({hour,count})),demand:{label:'Estimated daily demand',value:Math.ceil(Math.max(historical,upcoming)),method:'Greater of historical daily average or outstanding pre-orders.'}});
    },
  };
}
