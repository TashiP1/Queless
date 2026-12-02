import type { AuthSession, OrderStatus, Screen, StaffTab } from '../types';

type RefreshPolicy = { interval?: number; maxAge?: number };

export function refreshPlan(screen: Screen, role: AuthSession['user']['role'] | undefined, staffTab: StaffTab,
  orderStatus: OrderStatus, notifications: boolean) {
  const publicList = screen === 'home' || screen === 'restaurants';
  const restaurantDetails = ['scan', 'menu', 'queue', 'admin'].includes(screen);
  const menuVisible = screen === 'menu' || (screen === 'staff' && staffTab === 'Menu');
  const liveActivity = screen === 'queue' || screen === 'orders' || notifications;
  const plan: Partial<Record<'restaurants'|'menu'|'activity'|'dashboard', RefreshPolicy>> = {};

  if (publicList) plan.restaurants = { interval: 15_000, maxAge: 5_000 };
  else if (restaurantDetails) plan.restaurants = { maxAge: 30_000 };
  if (menuVisible) plan.menu = { interval: 60_000, maxAge: 60_000 };
  if (role === 'customer' && (liveActivity || screen === 'home')) {
    plan.activity = { interval: liveActivity ? 2_000 : 5_000 };
  }
  if (screen === 'staff') {
    if (staffTab === 'Queue') plan.dashboard = { interval: 2_000 };
    if (staffTab === 'Kitchen') plan.dashboard = { interval: orderStatus === 'active' ? 2_000 : 30_000 };
    if (staffTab === 'Settings') plan.dashboard = {};
  }
  return plan;
}
