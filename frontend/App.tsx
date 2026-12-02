import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useCameraPermissions } from 'expo-camera';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LoginScreen from './src/screens/auth/LoginScreen';
import AdminScreen from './src/screens/admin/AdminScreen';
import CustomerDialogs from './src/screens/customer/CustomerDialogs';
import { HomeScreen, MenuScreen, OrdersScreen, ProfileScreen, QueueScreen, ScanScreen } from './src/screens/customer/CustomerScreens';
import RestaurantsScreen from './src/screens/customer/RestaurantsScreen';
import StaffScreen from './src/screens/staff/StaffScreen';
import { appStyles as a } from './src/components/appStyles';
import { ApiError, reference, request } from './src/services/api';
import { colors, Icon, s } from './src/components/ui';
import { AuthSession, Entry, MenuItem, NewMenuItem, Order, OrderStatus, Restaurant, Screen, Sheet, StaffSession, StaffTab } from './src/types';
import { defaultRestaurantId, firstOrderPage, useQueueLessData } from './src/hooks/useQueueLessData';

function Application(){
  const [screen,setScreen]=useState<Screen>('login');
  const [sheet,setSheet]=useState<Sheet>(null);
  const [restaurantId,setRestaurantId]=useState(defaultRestaurantId);
  const [cart,setCart]=useState<Record<string,number>>({});
  const [category,setCategory]=useState('All Items');
  const [code,setCode]=useState('');
  const [receipt,setReceipt]=useState('');
  const [name,setName]=useState('');
  const [party,setParty]=useState('2');
  const [collection,setCollection]=useState('12:30');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [session,setSession]=useState<AuthSession|null>(null);
  const staff:StaffSession|null=session&&session.user.role!=='customer'&&session.user.role!=='admin'?{token:session.token,user:session.user}:null;
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [camera,setCamera]=useState(false);
  const [permission,requestPermission]=useCameraPermissions();
  const [orderPage,setOrderPage]=useState(firstOrderPage);
  const [staffTab,setStaffTab]=useState<StaffTab>('Queue');
  const submission=useRef(reference());
  const queueSubmission=useRef(reference());
  const scanLock=useRef(false);
  const hydrated=useRef(false);
  const activeToken=useRef<string|null>(null);
  const resumeAfterLogin=useRef<Screen>('home');
  const selectedRestaurant=useRef(restaurantId);
  const chooseRestaurant=useCallback((id:string)=>{
    selectedRestaurant.current=id;
    setRestaurantId(id);
  },[]);
  const clearSession=useCallback(()=>{
    activeToken.current=null;
    setSession(null);setScreen('login');setSheet(null);setCamera(false);
    setPassword('');setEmail('');setName('');setReceipt('');setCode('');
    setOrderPage(firstOrderPage);setCart({});
    submission.current=reference();queueSubmission.current=reference();setNotice('');
  },[]);
  const onSessionExpired=useCallback((token:string)=>{
    if(activeToken.current!==token)return;
    clearSession();
    setError('Your session has expired. Please sign in again.');
  },[clearSession]);
  const {restaurant,restaurants,menu,entries,orders,dashboard,visibleOrderPage,connected,refresh,recordEntry,recordOrder,recordMenuItem,recordRestaurant}=
    useQueueLessData(screen,session,restaurantId,staffTab,orderPage,sheet==='notifications',onSessionExpired);
  const entry=entries.find(e=>e.restaurantId===restaurantId&&e.status==='Waiting');
  const currentOrders=orders.filter(o=>o.restaurantId===restaurantId);
  const selectedItems=menu.filter(item=>item.available&&(cart[item.id]??0)>0);
  const count=selectedItems.reduce((sum,item)=>sum+cart[item.id],0);
  const total=selectedItems.reduce((sum,item)=>sum+item.price*cart[item.id],0);

  useEffect(()=>{
    let active=true;
    async function restorePreferences(){
      try{
        const stored=await AsyncStorage.getItem('queueless.preferences');
        const id=stored?JSON.parse(stored)?.restaurantId:undefined;
        if(active&&selectedRestaurant.current===defaultRestaurantId&&typeof id==='string'&&/^[a-z0-9-]{1,80}$/.test(id))chooseRestaurant(id);
      }catch{}finally{
        if(active)hydrated.current=true;
      }
    }
    void restorePreferences();
    void AsyncStorage.removeItem('queueless.customer').catch(()=>{});
    return ()=>{active=false;};
  },[chooseRestaurant]);
  useEffect(()=>{if(hydrated.current) AsyncStorage.setItem('queueless.preferences',JSON.stringify({restaurantId})).catch(()=>{});},[restaurantId]);

  useEffect(()=>{if(notice){const timer=setTimeout(()=>setNotice(''),7000);return()=>clearTimeout(timer);}},[notice]);
  const perform=async(fn:()=>Promise<void>)=>{if(busy)return;setBusy(true);setError('');try{await fn();}catch(e){if(e instanceof ApiError&&e.status===401&&activeToken.current)clearSession();setError(e instanceof Error?e.message:'Something went wrong. Please retry.');}finally{setBusy(false);}};
  const go=(value:Screen)=>{setScreen(staff?'staff':!session&&!['restaurants','home','menu'].includes(value)?'login':value);setError('');setSheet(null);setCamera(false);};
  const requireSignIn=(destination:Screen)=>{resumeAfterLogin.current=destination;go('login');};
  const openSheet=(value:Sheet)=>{setError('');setSheet(value);};
  const selectRestaurant=(r:Restaurant)=>{chooseRestaurant(r.id);setReceipt('');setCode('');setCart({});submission.current=reference();queueSubmission.current=reference();setCategory('All Items');go('home');};
  const verify=async(value:string)=>{
    const token=session?.token;
    const result=await request<{receipt:string}>(`/restaurants/${restaurantId}/verify-qr`,{method:'POST',token,body:{code:value.trim()}});
    setReceipt(result.receipt);setCamera(false);setScreen('home');setSheet('join');
  };
  const join=()=>perform(async()=>{
    if(!receipt){setSheet('manual');return;}
    const token=session?.token;
    let joined:Entry;
    try {
      joined=await request<Entry>(`/restaurants/${restaurantId}/queue`,{method:'POST',token,body:{receipt,name,partySize:Number(party),requestId:queueSubmission.current}});
    } catch (error) {
      if(error instanceof ApiError&&error.status===403){setReceipt('');go('scan');}
      throw error;
    }
    queueSubmission.current=reference();
    recordEntry(joined);
    setSheet(null);setScreen('queue');setNotice('Queue entry saved. Remain in the physical line.');
  });
  const submit=()=>perform(async()=>{
    if(selectedItems.length===0)return;
    const token=session?.token;
    const items=selectedItems.map(item=>({itemId:item.id,quantity:cart[item.id]}));
    const order=await request<Order>(`/restaurants/${restaurantId}/orders`,{method:'POST',token,body:{items,collectionTime:collection,idempotencyKey:submission.current}});
    submission.current=reference();setCart({});recordOrder(order);go('orders');setNotice('Pre-order confirmed. Pay at the restaurant when you collect.');
  });
  const staffRequest=(path:string,body?:unknown,method='PATCH')=>request(path,{token:staff?.token,method,body});
  const staffAction=(path:string,body:unknown)=>perform(async()=>{await staffRequest(path,body);await refresh();setNotice('Changes saved.');});
  const addMenuItem=(body:NewMenuItem,onSaved:()=>void)=>perform(async()=>{
    if(!staff)return;
    const {restaurantId:id}=staff.user;
    const item=await request<MenuItem>(`/restaurants/${id}/menu`,{token:staff.token,method:'POST',body});
    recordMenuItem(id,item);
    onSaved();
    setNotice('Menu item added.');
    await refresh();
  });
  const changeOrderPage=(status:OrderStatus,cursors:(string|null)[])=>setOrderPage({status,cursors});
  const signIn=async()=>{
    const result=await request<AuthSession>('/auth/login',{method:'POST',body:{email,password}});
    clearSession();activeToken.current=result.token;setSession(result);setPassword('');setError('');
    if(result.user.role==='customer'){setName(result.user.name);setCart(cart);setScreen(resumeAfterLogin.current);}
    else if(result.user.role==='admin'){setScreen('admin');}
    else {
      chooseRestaurant(result.user.restaurantId);setStaffTab(result.user.role==='kitchen'?'Kitchen':'Queue');setScreen('staff');
    }
    resumeAfterLogin.current='home';
  };
  const login=()=>perform(signIn);
  const register=(customerName:string)=>perform(async()=>{
    await request('/auth/register',{method:'POST',body:{name:customerName,email,password}});
    await signIn();
  });
  const logout=()=>perform(async()=>{
    try{if(session)await request('/auth/logout',{token:session.token,method:'POST',body:{}});}
    finally{clearSession();}
  });
  const beginCamera=async()=>{
    setError('');scanLock.current=false;
    try{const p=permission?.granted?permission:await requestPermission();if(p.granted)setCamera(true);else setError('Camera access is off. You can enter the restaurant code manually.');}catch{setError('Camera is unavailable. Enter the restaurant code manually.');}
  };
  const step=(id:string,delta:number)=>setCart(v=>({...v,[id]:Math.min(99,Math.max(0,(v[id]??0)+delta))}));
  return <View style={[a.root,screen==='login'&&a.authSurface]}><StatusBar style="dark"/><SafeAreaView style={a.safe} edges={['top','bottom']}><View style={[a.shell,screen==='login'&&a.authShell,Platform.OS==='web'&&(screen==='staff'||screen==='admin'||screen==='restaurants')&&a.webWorkspaceShell]}>
    {!connected&&<Pressable onPress={refresh} style={a.connection}><Icon name="cloud-offline-outline" size={16} color="#925515"/><Text style={a.connectionText}>Disconnected · data may be outdated · tap to retry</Text></Pressable>}
    {notice!==''&&<Pressable onPress={()=>setNotice('')} style={a.toast}><Icon name="checkmark-circle" size={20} color={colors.success}/><Text style={[s.muted,{flex:1,color:colors.ink}]}>{notice}</Text><Icon name="close" size={16}/></Pressable>}
    {error!==''&&!sheet&&<View accessibilityRole="alert" style={a.error}><Text style={a.errorText}>{error}</Text><Pressable onPress={()=>setError('')}><Icon name="close" size={18} color="#ab3045"/></Pressable></View>}
    {screen==='login'&&<LoginScreen email={email} password={password} busy={busy} setEmail={setEmail} setPassword={setPassword} onLogin={login} onRegister={register} onBrowse={()=>go('restaurants')}/>}
    {screen==='admin'&&session?.user.role==='admin'&&<AdminScreen token={session.token} restaurants={restaurants} onLogout={logout}
      onSessionExpired={onSessionExpired} onRestaurantAdded={recordRestaurant}/>}

    {screen==='scan'&&<ScanScreen restaurant={restaurant} beginCamera={beginCamera} openHelp={()=>openSheet('help')} openManual={()=>openSheet('manual')} go={go}/>}
    {screen==='home'&&<HomeScreen restaurant={restaurant} entry={entry} currentOrders={currentOrders} signedIn={Boolean(session)} go={go}
      openUpdates={()=>openSheet('notifications')} join={()=>!session?requireSignIn('scan'):go(entry?'queue':'scan')}/>}
    {screen==='menu'&&<MenuScreen restaurant={restaurant} menu={menu} cart={cart} category={category} setCategory={setCategory}
      step={step} count={count} total={total} signedIn={Boolean(session)} busy={busy} go={go} reviewOrder={()=>session?openSheet('summary'):requireSignIn('menu')}/>}
    {screen==='queue'&&<QueueScreen restaurant={restaurant} entries={entries} entry={entry} go={go}/>}
    {screen==='restaurants'&&<RestaurantsScreen restaurants={restaurants} signedIn={Boolean(session)} go={go} selectRestaurant={selectRestaurant}/>}
    {screen==='orders'&&<OrdersScreen currentOrders={currentOrders} go={go}/>}
    {screen==='profile'&&<ProfileScreen name={name} setName={setName} busy={busy} logout={logout} go={go} openHelp={()=>openSheet('help')}/>}
    {screen==='staff'&&staff&&<StaffScreen session={staff} restaurantName={restaurant.name} menu={menu} dashboard={dashboard}
      visibleOrderPage={visibleOrderPage} orderPage={orderPage} staffTab={staffTab} setStaffTab={setStaffTab}
      changeOrderPage={changeOrderPage} connected={connected} logout={logout} busy={busy} perform={perform} staffAction={staffAction} addMenuItem={addMenuItem}/>}
    {busy&&<View pointerEvents="none" style={a.loading}><ActivityIndicator color={colors.primary}/></View>}
  </View></SafeAreaView>

  <CustomerDialogs camera={camera} cameraGranted={Boolean(permission?.granted)} sheet={sheet} busy={busy} error={error}
    restaurant={restaurant} entry={entry} currentOrders={currentOrders} selectedItems={selectedItems} cart={cart} total={total} count={count}
    codeInput={{value:code,change:setCode}} nameInput={{value:name,change:setName}} partyInput={{value:party,change:setParty}} collectionInput={{value:collection,change:setCollection}}
    closeDialog={()=>{setCamera(false);setSheet(null);}} onScan={data=>{
      if(scanLock.current||busy)return;
      scanLock.current=true;
      perform(async()=>{try{await verify(data);}catch(error){setCamera(false);throw error;}});
    }} verifyCode={()=>perform(()=>verify(code))} join={join} submit={submit} browse={()=>go('restaurants')}/>
  </View>;
}
export default function App(){return <SafeAreaProvider><Application/></SafeAreaProvider>;}
