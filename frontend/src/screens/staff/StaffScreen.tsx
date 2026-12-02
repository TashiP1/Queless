import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { appStyles as a } from '../../components/appStyles';
import { Button, Card, colors, Empty, Field, Heading, Icon, Logo, s } from '../../components/ui';
import { request } from '../../services/api';
import StaffMenu from './StaffMenu';
import { OrderCard, waitLabel } from '../../components/appViews';
import { Dashboard, MenuItem, NewMenuItem, OrderPage, OrderStatus, Report, StaffSession, StaffTab } from '../../types';

type Props = {
  session: StaffSession;
  restaurantName: string;
  menu: MenuItem[];
  dashboard?: Dashboard;
  visibleOrderPage: Dashboard | null;
  orderPage: OrderPage;
  staffTab: StaffTab;
  setStaffTab: (tab: StaffTab) => void;
  changeOrderPage: (status: OrderStatus, cursors: (string | null)[]) => void;
  connected: boolean;
  logout: () => void;
  busy: boolean;
  perform: (action: () => Promise<void>) => void;
  staffAction: (path: string, body: unknown) => void;
  addMenuItem: (item: NewMenuItem, onSaved: () => void) => void;
};

export default function StaffScreen({
  session, restaurantName, dashboard, visibleOrderPage, orderPage, staffTab, setStaffTab,
  changeOrderPage, connected, logout, busy, perform, staffAction, menu, addMenuItem,
}: Props) {
  const { restaurantId, role } = session.user;
  const tabs: StaffTab[] = role === 'kitchen' ? ['Kitchen'] : ['Queue', 'Kitchen'];
  if (role === 'manager') tabs.push('Settings', 'Menu', 'Reports');
  const [settings, setSettings] = useState<Partial<Record<'capacity'|'opening'|'closing'|'serviceMinutes', string>>>({});
  const restaurant = dashboard?.restaurant;
  const capacity = settings.capacity ?? String(restaurant?.capacity ?? 2);
  const opening = settings.opening ?? restaurant?.open ?? '08:00';
  const closing = settings.closing ?? restaurant?.close ?? '22:00';
  const serviceMinutes = settings.serviceMinutes ?? String(restaurant?.defaultServiceMinutes ?? 6);
  const setCapacity = (value:string) => setSettings(previous => ({...previous,capacity:value}));
  const setOpening = (value:string) => setSettings(previous => ({...previous,opening:value}));
  const setClosing = (value:string) => setSettings(previous => ({...previous,closing:value}));
  const setServiceMinutes = (value:string) => setSettings(previous => ({...previous,serviceMinutes:value}));
  const [actualServiceMinutes,setActualServiceMinutes]=useState('6');
  const [report,setReport]=useState<Report|null>(null);
  const [startDate,setStartDate]=useState(new Date().toISOString().slice(0,10));
  const [endDate,setEndDate]=useState(new Date().toISOString().slice(0,10));
  const [qrInfo,setQrInfo]=useState<{code?:string;image?:string;expiresAt:string}|null>(null);
  return <><View style={a.topBar}><Logo/><Text style={[s.label,{color:colors.primary}]}>{session.user.role==='manager'?'Manager Workspace':session.user.role==='kitchen'?'Kitchen Workspace':'Staff Workspace'}</Text></View><ScrollView contentContainerStyle={a.content}><View style={s.between}><View><Text style={s.h2}>{dashboard?.restaurant.name??restaurantName}</Text><Text style={s.muted}>{session.user.name}</Text></View><Pressable accessibilityLabel="Sign out" disabled={busy} onPress={logout}><Icon name="log-out-outline"/></Pressable></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:9,paddingVertical:20}}>{tabs.map(t=><Pressable key={t} accessibilityRole="tab" accessibilityState={{selected:staffTab===t,disabled:busy}} disabled={busy} style={[a.chip,staffTab===t?{backgroundColor:colors.primary}:a.chipOutline]} onPress={()=>setStaffTab(t)}><Text style={{color:staffTab===t?'white':colors.ink,fontWeight:'600'}}>{t}</Text></Pressable>)}</ScrollView>
      {staffTab==='Queue'&&<View style={{gap:15}}><Card><View style={s.between}><Text style={s.h3}>Active queue</Text><Text style={[s.h2,{color:colors.primary}]}>{dashboard?.entries.length??0} guests</Text></View><Text style={s.muted}>Estimated new arrival wait · {waitLabel(dashboard?.restaurant.estimatedWait)}</Text></Card>{dashboard?.entries.map(e=><Card key={e.id} style={{gap:13}}><View style={s.between}><Text style={s.h3}>#{String(e.position).padStart(2,'0')} · {e.name}</Text><Text style={s.muted}>{e.partySize} guests</Text></View><Text style={s.muted}>Estimated wait · {waitLabel(e.estimatedWait)}</Text>{(dashboard.queueOrders??dashboard.orders).filter(order=>order.queueEntryId===e.id).map(order=><Text key={order.id} style={s.body}>Order #{order.id.slice(0,6).toUpperCase()} · {order.status} · {order.collectionTime}{'\n'}{order.items.map(item=>`${item.quantity} × ${item.name}`).join(', ')}</Text>)}<View style={[s.row,{flexWrap:'wrap'}]}><Button small title="Served" disabled={busy} onPress={()=>staffAction(`/entries/${e.id}`,{status:'Served',serviceMinutes:Number(actualServiceMinutes)})}/><Button small outline title="Absent" disabled={busy} onPress={()=>staffAction(`/entries/${e.id}`,{status:'Absent'})}/><Button small outline title="Move up" disabled={busy||(e.position??1)<=1} onPress={()=>staffAction(`/entries/${e.id}/position`,{position:(e.position??1)-1})}/></View></Card>)}<Field label="Actual service duration for next served guest (minutes)" value={actualServiceMinutes} onChangeText={setActualServiceMinutes} numeric/><Text style={s.muted}>Enter the measured service duration before marking Served. Staff can track guests manually if disconnected; updates require reconnection.</Text>{dashboard?.entries.length===0&&<Empty title="All caught up" body="New guests will appear here when they join."/>}</View>}
      {staffTab==='Kitchen'&&<View style={{gap:15}}>
        <View style={s.row}>
          <Button small title="Active orders" outline={orderPage.status!=='active'} disabled={busy} onPress={()=>{if(orderPage.status!=='active')changeOrderPage('active',[null]);}}/>
          <Button small title="Completed orders" outline={orderPage.status!=='completed'} disabled={busy} onPress={()=>{if(orderPage.status!=='completed')changeOrderPage('completed',[null]);}}/>
        </View>
        {!visibleOrderPage&&connected&&<ActivityIndicator accessibilityLabel="Loading orders" color={colors.primary}/>}
        {visibleOrderPage?.orders.map(order=><OrderCard key={order.id} order={order} staffRole={session.user.role} busy={busy} advance={status=>staffAction(`/orders/${order.id}`,{status})}/>)}
        {visibleOrderPage?.orders.length===0&&<Empty icon="restaurant-outline"
          title={orderPage.cursors.length>1?'No orders on this page':orderPage.status==='active'?'Kitchen is all clear':'No completed orders'}
          body={orderPage.cursors.length>1?'Go back to see recent orders.':orderPage.status==='active'?'Incoming pre-orders will appear here automatically.':'Completed pre-orders will appear here.'}/>}
        {(orderPage.cursors.length>1||visibleOrderPage?.nextCursor)&&<View style={s.between}>
          <Button small outline title="Previous" disabled={busy||orderPage.cursors.length===1} onPress={()=>changeOrderPage(orderPage.status,orderPage.cursors.slice(0,-1))}/>
          <Text style={s.muted}>Page {orderPage.cursors.length}</Text>
          <Button small outline title="Next" disabled={busy||!visibleOrderPage?.nextCursor} onPress={()=>{
            if(visibleOrderPage?.nextCursor)changeOrderPage(orderPage.status,[...orderPage.cursors,visibleOrderPage.nextCursor]);
          }}/>
        </View>}
      </View>}
      {staffTab==='Settings'&&<View style={{gap:18}}><Card style={{gap:17}}><Heading title="Service settings"/><Field label="Active service capacity" value={capacity} onChangeText={setCapacity} numeric/><View style={s.row}><View style={{flex:1}}><Field label="Opening (HH:MM)" value={opening} onChangeText={setOpening}/></View><View style={{flex:1}}><Field label="Closing (HH:MM)" value={closing} onChangeText={setClosing}/></View></View><Field label="Default service duration (minutes)" value={serviceMinutes} onChangeText={setServiceMinutes} numeric/><Button title="Save settings" disabled={busy||!dashboard} onPress={()=>staffAction(`/restaurants/${restaurantId}/settings`,{capacity:Number(capacity),open:opening,close:closing,defaultServiceMinutes:Number(serviceMinutes)})}/><Button title={dashboard?.restaurant.accepting?'Pause new registrations':'Reopen queue'} outline disabled={busy||!dashboard} onPress={()=>staffAction(`/restaurants/${restaurantId}/settings`,{accepting:!dashboard?.restaurant.accepting})}/></Card><Card style={{gap:14}}><Heading title="On-site QR code" subtitle="Display the QR image and its six-character manual entry code at your restaurant. Save both when generated. A new code replaces the previous one."/>{qrInfo&&<>{qrInfo.image&&<Image source={{uri:qrInfo.image}} accessibilityLabel="Scannable restaurant QR code" style={{width:184,height:184,alignSelf:'center'}}/>}{qrInfo.code&&<View style={{gap:5}}><Text style={s.label}>Manual entry code</Text><Text selectable style={[s.body,{color:colors.primary}]}>{qrInfo.code}</Text></View>}<Text style={s.muted}>Expires {new Date(qrInfo.expiresAt).toLocaleString()}</Text></>}<Button outline title="Check current expiration" disabled={busy} onPress={()=>perform(async()=>{const info=await request<{expiresAt:string}>(`/restaurants/${restaurantId}/qr`,{token:session.token});setQrInfo(previous=>previous?.expiresAt===info.expiresAt?previous:info);})}/><Button title="Generate new code (24 hours)" disabled={busy} onPress={()=>perform(async()=>setQrInfo(await request(`/restaurants/${restaurantId}/qr/rotate`,{token:session.token,method:'POST',body:{}})))}/></Card></View>}
      {staffTab==='Menu'&&<StaffMenu items={menu} busy={busy} addItem={addMenuItem}
        updateItem={(id,changes)=>staffAction(`/restaurants/${restaurantId}/menu/${id}`,changes)}/>}
      {staffTab==='Reports'&&<View style={{gap:18}}><Heading title="A clearer picture of your day" subtitle="Historical activity and a simple demand estimate."/><Field label="From (YYYY-MM-DD)" value={startDate} onChangeText={setStartDate}/><Field label="To (YYYY-MM-DD)" value={endDate} onChangeText={setEndDate}/><Button title="View report" disabled={busy} onPress={()=>perform(async()=>setReport(await request(`/restaurants/${restaurantId}/reports?start=${encodeURIComponent(startDate)}&end=${encodeURIComponent(endDate)}`,{token:session.token})))}/>{report&&(report.empty?<Empty title="No data" body="There is no activity in this date range."/>:<><Card style={{gap:13}}><Text style={s.h2}>Activity overview</Text><Metric label="Customers" value={String(report.customerCount)}/><Metric label="Pre-orders" value={String(report.orderCount)}/><Metric label="Average actual wait" value={waitLabel(report.averageWait)}/><Metric label={report.demand.label} value={String(report.demand.value)}/><Text style={s.muted}>{report.demand.method}</Text></Card><Card style={{gap:13}}><Text style={s.h2}>Popular items</Text>{report.popularItems.map(i=><Metric key={i.name} label={i.name} value={String(i.quantity)}/>)}{report.popularItems.length===0&&<Text style={s.muted}>No orders in this period</Text>}</Card><Card style={{gap:13}}><Text style={s.h2}>Arrivals by hour</Text>{[...report.peakPeriods].sort((a,b)=>b.count-a.count).map(p=><Metric key={p.hour} label={`${p.hour}:00 · restaurant time`} value={`${p.count} guests`}/>)}</Card></>)}</View>}
    </ScrollView></>;
}

function Metric({label,value}:{label:string;value:string}){return <View style={s.between}><Text style={[s.body,{flex:1}]}>{label}</Text><Text style={[s.h3,{color:colors.primary}]}>{value}</Text></View>;}
