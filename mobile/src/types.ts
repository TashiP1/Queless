export type Restaurant = { id:string; name:string; tagline:string; cuisine:string; city:string; distance:string; image:string; open:string; close:string; timezone:string; capacity:number; accepting:boolean; defaultServiceMinutes:number; queueLength:number; estimatedWait:number|null };
export type MenuItem = { id:string; name:string; description:string; price:number; category:string; image:string; available:boolean };
export type Entry = {id:string; restaurantId:string; name:string; partySize:number; status:string; position:number|null; estimatedWait:number|null; joinedAt:string};
export type Order = {id:string; restaurantId:string; status:string; collectionTime:string; total:number; queueEntryId:string|null; createdAt:string; items:{itemId:string;name:string;quantity:number;price:number;image:string}[]};
export type AuthSession = {
  token:string;
  expiresAt:string;
  user:{id:string;email:string;name:string} & (
    {role:'customer'} | {role:'admin'} | {role:'staff'|'kitchen'|'manager';restaurantId:string}
  );
};
export type Dashboard = {restaurant:Restaurant;entries:Entry[];orders:Order[]};
export type Report = {empty:boolean;customerCount:number;orderCount:number;averageWait:number|null;popularItems:{name:string;quantity:number}[];peakPeriods:{hour:string;count:number}[];demand:{label:string;value:number;method:string}};
export type ApiKey = { id:string; name:string; createdAt:string; expiresAt:string; revokedAt:string|null };
