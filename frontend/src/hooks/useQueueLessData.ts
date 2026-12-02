import { useEffect, useMemo, useState } from 'react';
import catalog from '../../../shared/catalog.json';
import { request } from '../services/api';
import { refreshPlan } from '../utils/refreshPlan';
import type { AuthSession, Dashboard, Entry, MenuItem, Order, OrderPage, Restaurant, Screen, StaffTab } from '../types';
import { RefreshJob, useScreenRefresh } from './useScreenRefresh';

const fallbackRestaurants = catalog.restaurants.map(r => ({
  ...r, queueLength:0, estimatedWait:null,
})) as Restaurant[];
export const defaultRestaurantId = 'garden-bistro';
export const firstOrderPage: OrderPage = { status:'active', cursors:[null] };
const emptyActivity: { entries:Entry[]; orders:Order[] } = { entries:[], orders:[] };

export function useQueueLessData(screen: Screen, session: AuthSession | null, restaurantId: string, staffTab: StaffTab,
  orderPage: OrderPage, notifications: boolean, onSessionExpired: (token: string) => void) {
  const [restaurants, setRestaurants] = useState(fallbackRestaurants);
  const [menus, setMenus] = useState<Record<string, MenuItem[]>>({ [defaultRestaurantId]:catalog.menu });
  const [activity, setActivity] = useState<{ token:string; entries:Entry[]; orders:Order[] } | null>(null);
  const [dashboardResponse, setDashboard] = useState<{ key:string; token:string; data:Dashboard } | null>(null);
  const token = session?.token;
  const role = session?.user.role;
  const activityKey = `activity:${token}`;
  const dashboardStatus = staffTab === 'Kitchen' ? orderPage.status : 'active';
  const cursor = staffTab === 'Kitchen' ? orderPage.cursors.at(-1) ?? null : null;
  const dashboardKey = `dashboard:${token}:${restaurantId}:${dashboardStatus}:${cursor ?? ''}`;

  useEffect(() => {
    setActivity(previous => previous?.token === token ? previous : null);
    setDashboard(previous => previous?.token === token ? previous : null);
  }, [token]);

  const jobs = useMemo(() => {
    const plan = refreshPlan(screen, role, staffTab, dashboardStatus, notifications);
    const next: RefreshJob[] = [];
    const load = <T,>(path: string, apply: (data: T) => void, auth?: string) =>
      async (signal: AbortSignal) => {
        const data = await request<T>(path, { token:auth, signal });
        if (!signal.aborted) apply(data);
      };
    if (plan.restaurants) next.push({ key:'restaurants', ...plan.restaurants, load:load<Restaurant[]>('/restaurants', setRestaurants) });
    if (plan.menu) next.push({
      key:`menu:${restaurantId}`, ...plan.menu,
      load:load<MenuItem[]>(`/restaurants/${restaurantId}/menu`, data => setMenus(previous => ({ ...previous, [restaurantId]:data }))),
    });
    if (plan.activity && token) next.push({
      key:activityKey, token, ...plan.activity,
      load:load<typeof emptyActivity>('/me', data => setActivity({ token, ...data }), token),
    });
    if (plan.dashboard && token) next.push({
      key:dashboardKey, token, ...plan.dashboard,
      load:load<Dashboard>(`/restaurants/${restaurantId}/dashboard?orderStatus=${dashboardStatus}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
        data => setDashboard({ key:dashboardKey, token, data }), token),
    });
    return next;
  }, [screen, role, staffTab, dashboardStatus, notifications, restaurantId, token, activityKey, dashboardKey, cursor]);
  const { connected, refresh, invalidate } = useScreenRefresh(jobs, onSessionExpired);
  const customerActivity = activity && activity.token === token ? activity : emptyActivity;
  const latestDashboard = dashboardResponse && dashboardResponse.token === token ? dashboardResponse : null;

  function recordActivity(update: (current: typeof emptyActivity) => typeof emptyActivity) {
    if (!token) return;
    invalidate(activityKey);
    setActivity(previous => ({ token, ...update(previous?.token === token ? previous : emptyActivity) }));
  }

  return {
    restaurants,
    menu: menus[restaurantId] ?? [],
    restaurant: restaurants.find(item => item.id === restaurantId) ?? fallbackRestaurants[0],
    entries: customerActivity.entries, orders: customerActivity.orders,
    dashboard: latestDashboard?.data,
    visibleOrderPage: latestDashboard?.key === dashboardKey ? latestDashboard.data : null,
    connected, refresh,
    recordRestaurant: (restaurant: Restaurant) => {
      invalidate('restaurants');
      setRestaurants(previous => [...previous.filter(item => item.id !== restaurant.id), restaurant]);
    },
    recordMenuItem: (id: string, item: MenuItem) => {
      invalidate(`menu:${id}`);
      setMenus(previous => ({ ...previous, [id]:[...(previous[id] ?? []).filter(row => row.id !== item.id), item] }));
    },
    recordEntry: (entry: Entry) => recordActivity(current => ({
      ...current, entries:[entry, ...current.entries.filter(item => item.id !== entry.id)],
    })),
    recordOrder: (order: Order) => recordActivity(current => ({
      ...current, orders:[order, ...current.orders.filter(item => item.id !== order.id)],
    })),
  };
}
