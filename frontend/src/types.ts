export type Restaurant = { id:string; name:string; tagline:string; cuisine:string; city:string; address?:string|null; latitude?:number|null; longitude?:number|null; distance:string; image:string; open:string; close:string; timezone:string; capacity:number; accepting:boolean; defaultServiceMinutes:number; queueLength:number; estimatedWait:number|null };
export type MenuItem = { id:string; name:string; description:string; price:number; category:string; image:string; available:boolean };
export type NewMenuItem = Pick<MenuItem, 'name'|'description'|'price'|'category'|'available'> & { requestId:string };
export type Entry = {id:string; restaurantId:string; name:string; partySize:number; status:string; position:number|null; estimatedWait:number|null; joinedAt:string};
export type Order = {id:string; restaurantId:string; status:string; collectionTime:string; total:number; queueEntryId:string|null; createdAt:string; items:{itemId:string;name:string;quantity:number;price:number;image:string}[]};
export type AuthSession = {
  token:string;
  expiresAt:string;
  user:{id:string;email:string;name:string} & (
    {role:'customer'} | {role:'admin'} | {role:'staff'|'kitchen'|'manager';restaurantId:string}
  );
};
export type Dashboard = {restaurant:Restaurant;entries:Entry[];orders:Order[];queueOrders:Order[];nextCursor:string|null};
export type StaffSession = { token:string; user:Extract<AuthSession['user'], {restaurantId:string}> };
export type Screen = 'login'|'scan'|'home'|'menu'|'queue'|'profile'|'restaurants'|'orders'|'staff'|'admin';
export type Sheet = 'manual'|'join'|'summary'|'help'|'notifications'|null;
export type StaffTab = 'Queue'|'Kitchen'|'Settings'|'Menu'|'Reports';
export type OrderStatus = 'active'|'completed';
export type OrderPage = {status:OrderStatus; cursors:(string|null)[]};
export type Report = {empty:boolean;customerCount:number;orderCount:number;averageWait:number|null;popularItems:{name:string;quantity:number}[];peakPeriods:{hour:string;count:number}[];demand:{label:string;value:number;method:string}};
