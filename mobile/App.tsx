import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { CameraView, useCameraPermissions } from 'expo-camera';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LoginScreen from './src/LoginScreen';
import ApiKeysScreen from './src/ApiKeysScreen';
import AdminScreen from './src/AdminScreen';
import catalog from '../shared/catalog.json';
import { ApiError, reference, request } from './src/api';
import { Asset, Button, Card, colors, Empty, Field, Heading, Icon, IconName, Logo, money, s, Status } from './src/ui';
import { AuthSession, Dashboard, Entry, MenuItem, Order, Report, Restaurant } from './src/types';

type Screen='login'|'scan'|'home'|'menu'|'queue'|'profile'|'restaurants'|'orders'|'staff'|'admin';
type Sheet='manual'|'join'|'summary'|'help'|'notifications'|null;
const fallbackRestaurants=catalog.restaurants.map(({qrCode,qrExpires,...r})=>({...r,queueLength:0,estimatedWait:null})) as Restaurant[];
const widthLimit=760;
const nextStatus:Record<string,string>={Pending:'Preparing',Preparing:'Ready',Ready:'Completed'};
const orderStages=['Pending','Preparing','Ready','Completed'];
const defaultRestaurantId='garden-bistro';

function Application(){
  const {width}=useWindowDimensions();
  const [screen,setScreen]=useState<Screen>('login');
  const [sheet,setSheet]=useState<Sheet>(null);
  const [restaurants,setRestaurants]=useState<Restaurant[]>(fallbackRestaurants);
  const [restaurantId,setRestaurantId]=useState(defaultRestaurantId);
  const [loadedMenu,setLoadedMenu]=useState<{restaurantId:string;items:MenuItem[]}>({restaurantId:defaultRestaurantId,items:catalog.menu});
  const [entries,setEntries]=useState<Entry[]>([]);
  const [orders,setOrders]=useState<Order[]>([]);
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
  const [connected,setConnected]=useState(true);
  const [lastSync,setLastSync]=useState(0);
  const [session,setSession]=useState<AuthSession|null>(null);
  const staff=session&&session.user.role!=='customer'&&session.user.role!=='admin'?{token:session.token,user:session.user}:null;
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [camera,setCamera]=useState(false);
  const [permission,requestPermission]=useCameraPermissions();
  const [dashboard,setDashboard]=useState<Dashboard|null>(null);
  const [staffTab,setStaffTab]=useState('Queue');
  const [capacity,setCapacity]=useState('2');
  const [opening,setOpening]=useState('08:00');
  const [closing,setClosing]=useState('22:00');
  const [serviceMinutes,setServiceMinutes]=useState('6');
  const [actualServiceMinutes,setActualServiceMinutes]=useState('6');
  const [report,setReport]=useState<Report|null>(null);
  const [startDate,setStartDate]=useState(new Date().toISOString().slice(0,10));
  const [endDate,setEndDate]=useState(new Date().toISOString().slice(0,10));
  const [qrInfo,setQrInfo]=useState<{code?:string;image?:string;expiresAt:string}|null>(null);
  const submission=useRef(reference());
  const queueSubmission=useRef(reference());
  const scanLock=useRef(false);
  const hydrated=useRef(false);
  const activeToken=useRef<string|null>(null);
  const resumeAfterLogin=useRef<Screen>('home');
  const selectedRestaurant=useRef(restaurantId);
  const refreshSequence=useRef(0);
  const appliedRefresh=useRef(0);
  const chooseRestaurant=useCallback((id:string)=>{
    selectedRestaurant.current=id;
    setRestaurantId(id);
  },[]);
  const restaurant=restaurants.find(r=>r.id===restaurantId)??fallbackRestaurants[0];
  const menu=loadedMenu.restaurantId===restaurantId?loadedMenu.items:[];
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
        if(active&&selectedRestaurant.current===defaultRestaurantId&&typeof id==='string'&&fallbackRestaurants.some(r=>r.id===id))chooseRestaurant(id);
      }catch{}finally{
        if(active)hydrated.current=true;
      }
    }
    void restorePreferences();
    void AsyncStorage.removeItem('queueless.customer').catch(()=>{});
    return ()=>{active=false;};
  },[chooseRestaurant]);
  useEffect(()=>{if(hydrated.current) AsyncStorage.setItem('queueless.preferences',JSON.stringify({restaurantId})).catch(()=>{});},[restaurantId]);

  const clearSession=useCallback(()=>{
    activeToken.current=null;
    setSession(null);setScreen('login');setSheet(null);setCamera(false);
    setPassword('');setEmail('');setName('');setReceipt('');setCode('');
    setEntries([]);setOrders([]);setDashboard(null);setReport(null);setQrInfo(null);
    setCart({});
    submission.current=reference();queueSubmission.current=reference();setNotice('');setLastSync(0);setConnected(true);
  },[]);

  const refresh=useCallback(async()=>{
    const token=session?.token??null;
    const sequence=++refreshSequence.current;
    const isCurrent=()=>sequence>appliedRefresh.current&&activeToken.current===token&&selectedRestaurant.current===restaurantId;
    try{
      const [rs,items,data]=await Promise.all([
        request<Restaurant[]>('/restaurants'),request<MenuItem[]>(`/restaurants/${restaurantId}/menu`),
        !session || session.user.role==='admin' ? null : session.user.role==='customer'
          ?request<{entries:Entry[];orders:Order[]}>('/me',{token:session.token}).then(me=>({kind:'customer' as const,...me}))
          :request<Dashboard>(`/restaurants/${session.user.restaurantId}/dashboard`,{token:session.token}).then(d=>({kind:'business' as const,dashboard:d}))
      ]);
      if(!isCurrent())return;
      appliedRefresh.current=sequence;
      setRestaurants(rs);setLoadedMenu({restaurantId,items});setConnected(true);setLastSync(Date.now());
      if(data?.kind==='business')setDashboard(data.dashboard);
      else if(data) {setEntries(data.entries);setOrders(data.orders);}
    }catch(e){
      if(!isCurrent())return;
      appliedRefresh.current=sequence;
      if(e instanceof ApiError&&e.status===401){clearSession();setError('Your session has expired. Please sign in again.');}
      else setConnected(false);
    }
  },[restaurantId,session,clearSession]);
  useEffect(() => {
    let stopped = false;
    let refreshing = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function refreshQueue() {
      if (stopped || refreshing) return;

      clearTimeout(timer);
      refreshing = true;

      try {
        await refresh();
      } finally {
        refreshing = false;
        if (!stopped && AppState.currentState === 'active') {
          timer = setTimeout(refreshQueue, 2000);
        }
      }
    }

    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        void refreshQueue();
      } else {
        clearTimeout(timer);
      }
    });

    void refreshQueue();

    return () => {
      stopped = true;
      clearTimeout(timer);
      subscription.remove();
    };
  }, [refresh]);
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
    appliedRefresh.current=refreshSequence.current;
    setEntries(previous=>[joined,...previous.filter(item=>item.id!==joined.id)]);
    setSheet(null);setScreen('queue');setNotice('Queue entry saved. Remain in the physical line.');await refresh();
  });
  const submit=()=>perform(async()=>{
    if(selectedItems.length===0)return;
    const token=session?.token;
    const items=selectedItems.map(item=>({itemId:item.id,quantity:cart[item.id]}));
    const order=await request<Order>(`/restaurants/${restaurantId}/orders`,{method:'POST',token,body:{items,collectionTime:collection,idempotencyKey:submission.current}});
    appliedRefresh.current=refreshSequence.current;
    submission.current=reference();setCart({});setOrders(v=>[order,...v.filter(o=>o.id!==order.id)]);go('orders');setNotice('Pre-order confirmed. Pay at the restaurant when you collect.');
  });
  const staffRequest=(path:string,body?:unknown,method='PATCH')=>request(path,{token:staff?.token,method,body});
  const staffAction=(path:string,body:unknown)=>perform(async()=>{await staffRequest(path,body);await refresh();setNotice('Changes saved.');});
  const signIn=async()=>{
    const result=await request<AuthSession>('/auth/login',{method:'POST',body:{email,password}});
    let d:Dashboard|null=null;
    if(result.user.role!=='customer'&&result.user.role!=='admin')d=await request<Dashboard>(`/restaurants/${result.user.restaurantId}/dashboard`,{token:result.token});
    clearSession();activeToken.current=result.token;setSession(result);setPassword('');setError('');
    if(result.user.role==='customer'){setName(result.user.name);setCart(cart);setScreen(resumeAfterLogin.current);}
    else if(result.user.role==='admin'){setScreen('admin');}
    else {
      chooseRestaurant(result.user.restaurantId);setStaffTab(result.user.role==='kitchen'?'Kitchen':'Queue');setScreen('staff');
      if(d){setDashboard(d);setCapacity(String(d.restaurant.capacity));setOpening(d.restaurant.open);setClosing(d.restaurant.close);setServiceMinutes(String(d.restaurant.defaultServiceMinutes));}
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
  const waitLabel=(n:number|null|undefined)=>n==null?'Unavailable':`${n} min`;
  const topBar=(title:string,back:Screen='home',cartIcon=false)=><View style={a.topBar}><Pressable accessibilityLabel="Go back" onPress={()=>go(back)} hitSlop={14}><Icon name="chevron-back" color={colors.ink}/></Pressable><Text style={a.pageTitle}>{title}</Text>{cartIcon?<Pressable accessibilityLabel={`Shopping cart, ${count} items`} onPress={()=>session?openSheet('summary'):requireSignIn('menu')}><Icon name="cart-outline" color={colors.ink} size={28}/>{count>0&&<View style={a.cartBadge}><Text style={a.cartBadgeText}>{count}</Text></View>}</Pressable>:<View style={{width:24}}/>}</View>;
  const restaurantCard=(compact=false)=><Pressable accessibilityRole="button" onPress={()=>go('restaurants')}>{compact?<Card style={{padding:8}}><View style={s.row}><Asset name={restaurant.image} style={a.restaurantThumb}/><View style={{flex:1,gap:4}}><Text style={s.h2}>{restaurant.name}</Text><Text style={s.body}>{restaurant.tagline}</Text></View><Icon name="chevron-forward" color={colors.ink} size={20}/></View></Card>:<View style={a.hero}><Asset name={restaurant.image} style={StyleSheet.absoluteFill}/><LinearGradient colors={['rgba(0,0,0,0)','#17160ee8']} style={a.heroShade}><View style={a.heroIcon}><Icon name="restaurant" size={25}/></View><View style={{flex:1,gap:4}}><Text style={a.heroTitle}>{restaurant.name}</Text><Text style={a.heroSub}>{restaurant.cuisine} · {restaurant.city}</Text></View><Icon name="chevron-forward" color="white"/></LinearGradient></View>}</Pressable>;
  const stats=()=> <View style={[a.stats,width<350&&{flexDirection:'column'}]}><Card style={a.stat}><View style={s.row}><View style={a.statIcon}><Icon name="people-outline" size={23}/></View><View style={{flex:1}}><Text style={a.statLabel}>Your Queue Position</Text><Text style={a.statValue}>{entry?.position?String(entry.position).padStart(2,'0'):'—'}</Text></View></View></Card><Card style={a.stat}><View style={s.row}><View style={a.statIcon}><Icon name="time-outline" size={25}/></View><View style={{flex:1}}><Text style={a.statLabel}>Estimated Wait</Text><Text style={a.statValue}>{waitLabel(entry?entry.estimatedWait:restaurant.estimatedWait)}</Text></View></View></Card></View>;
  const orderCard=(o:Order,staffMode=false)=><Card key={o.id}><View style={s.between}><Text style={s.h3}>Order #{o.id.slice(0,6).toUpperCase()}</Text><Status value={o.status}/></View><View style={{gap:8,marginVertical:15}}>{o.items.map(i=><View key={i.itemId} style={s.between}><Text style={s.body}>{i.quantity} × {i.name}</Text><Text style={s.body}>{money(i.price*i.quantity)}</Text></View>)}</View><View style={s.divider}/><View style={s.between}><Text style={s.muted}>Collection estimate · {o.collectionTime}</Text><Text style={[s.h3,{color:colors.primary}]}>{money(o.total)}</Text></View><Text style={[s.muted,{marginTop:8}]}>{o.queueEntryId?(staffMode?'Linked to a queue entry':'Linked to your queue entry'):'Pre-order only · no queue position reserved'}</Text>{!staffMode&&<View accessible accessibilityLabel={`Order progress: ${o.status}`} style={[s.row,{flexWrap:'wrap',marginTop:12}]}>
      {orderStages.map((stage,index)=><Text key={stage} style={[s.muted,{color:index<=orderStages.indexOf(o.status)?colors.primary:undefined,fontWeight:stage===o.status?'700':'400'}]}>{stage}</Text>)}
    </View>}{staffMode&&nextStatus[o.status]&&(staff?.user.role!=='kitchen'||o.status!=='Ready')&&<View style={{marginTop:14}}><Button small title={`Mark ${nextStatus[o.status]}`} disabled={busy} onPress={()=>staffAction(`/orders/${o.id}`,{status:nextStatus[o.status]})}/></View>}</Card>;

  return <View style={a.root}><StatusBar style="dark"/><SafeAreaView style={a.safe} edges={['top','bottom']}><View
    style={[
      a.shell,
      Platform.OS === 'web' && screen === 'staff' && { maxWidth: 1100 },
    ]}
  >
    {(!connected||(lastSync>0&&Date.now()-lastSync>30000))&&<Pressable onPress={refresh} style={a.connection}><Icon name="cloud-offline-outline" size={16} color="#925515"/><Text style={a.connectionText}>Disconnected · data may be outdated · tap to retry</Text></Pressable>}
    {notice!==''&&<Pressable onPress={()=>setNotice('')} style={a.toast}><Icon name="checkmark-circle" size={20} color={colors.success}/><Text style={[s.muted,{flex:1,color:colors.ink}]}>{notice}</Text><Icon name="close" size={16}/></Pressable>}
    {error!==''&&!sheet&&<View accessibilityRole="alert" style={a.error}><Text style={a.errorText}>{error}</Text><Pressable onPress={()=>setError('')}><Icon name="close" size={18} color="#ab3045"/></Pressable></View>}
    {screen==='login'&&<LoginScreen email={email} password={password} busy={busy} setEmail={setEmail} setPassword={setPassword} onLogin={login} onRegister={register} onBrowse={()=>go('restaurants')}/>}
    {screen==='admin'&&session?.user.role==='admin'&&<AdminScreen token={session.token} restaurants={restaurants} onLogout={logout}/>}
    {screen==='scan'&&<ScrollView contentContainerStyle={[a.content,a.scanContent]} showsVerticalScrollIndicator={false}>
      <View style={[s.between,{marginBottom:23}]}><View style={{flex:1,alignItems:'center',paddingLeft:46}}><Logo/></View><Pressable style={a.help} onPress={()=>openSheet('help')}><Icon name="help-circle-outline" size={18}/><Text style={{color:colors.primary,fontSize:13}}>Help</Text></Pressable></View>
      <Text style={[s.h1,{textAlign:'center',fontSize:24,marginTop:8}]}>Scan Restaurant QR Code</Text>
      <Text style={[s.body,{textAlign:'center',marginTop:8,marginBottom:24}]}>Scan the QR code displayed at {restaurant.name} to join its queue.</Text>
      <Pressable accessibilityRole="button" onPress={beginCamera} style={a.scanner}>
        <Icon name="qr-code-outline" color={colors.surface} size={62}/>
        <Text style={a.scanHint}>Open camera</Text>
      </Pressable>
      <View style={[s.row,{marginVertical:22}]}><View style={a.orLine}/><Text style={s.body}>OR</Text><View style={a.orLine}/></View>
      <Button title="Enter Code Manually" icon="keypad-outline" outline onPress={()=>openSheet('manual')}/>
      <Pressable style={a.findButton} onPress={()=>go('restaurants')}><Icon name="location-outline"/><Text style={[s.h3,{fontSize:15,flex:1}]}>Find Restaurants Near Me</Text><Icon name="chevron-forward" color={colors.ink} size={20}/></Pressable>
      <Pressable onPress={()=>go('home')} style={{alignItems:'center',paddingTop:16}}><Text style={[s.muted,{color:colors.primary}]}>Explore the menu first →</Text></Pressable>
    </ScrollView>}
    {screen==='home'&&<><ScrollView contentContainerStyle={a.content} showsVerticalScrollIndicator={false}>
      <View style={[s.between,{marginBottom:25}]}><Logo/><View style={[s.row,{gap:18}]}><Pressable accessibilityLabel="Notifications" onPress={()=>openSheet('notifications')}><Icon name="notifications-outline" color={colors.ink}/>{currentOrders.some(o=>o.status==='Ready')&&<View style={a.notificationDot}/>}</Pressable><Pressable accessibilityLabel="Profile" onPress={()=>go('profile')} style={a.profileIcon}><Icon name="person-outline"/></Pressable></View></View>
      {restaurantCard()}
      <View style={{paddingHorizontal:7,marginTop:18,marginBottom:23}}><Heading title="Welcome to QueueLess 👋" subtitle="Join a queue, pre-order your meal, and enjoy a smoother dining experience."/></View>
      <View style={{gap:10}}>
        <Button title={entry?'View Queue':'Join Queue'} onPress={()=>!session?requireSignIn('scan'):entry?go('queue'):go('scan')}/>
        <Button title="Pre-order Food" icon="restaurant-outline" outline onPress={()=>go('menu')}/>
      </View>
      <View style={{marginTop:18}}>{stats()}</View><Text style={[s.body,{marginVertical:12}]}>{restaurant.queueLength} waiting · Open {restaurant.open}–{restaurant.close}</Text>
      <Card style={{marginTop:0,borderTopWidth:0,borderTopLeftRadius:0,borderTopRightRadius:0,padding:17}}><View style={[s.row,{alignItems:'flex-start'}]}><View style={[s.dot,{backgroundColor:colors.success,marginTop:5,width:14,height:14,borderRadius:8}]}/><View style={{flex:1,gap:4}}><Text style={s.h3}>Queue Status: <Text style={{color:colors.primary}}>{entry?'Waiting':'Ready to join'}</Text></Text><Text style={s.muted}>{entry?'You’ll see updates here when it’s your turn.':'Scan the restaurant QR code to save your place.'}</Text></View></View></Card>
      <Text style={[s.muted,{fontSize:11,textAlign:'center',marginTop:13}]}>Wait times are estimates · Stay in the physical queue</Text>
    </ScrollView>{session?bottomNav(screen,go):<Button title="Sign in or create an account" outline onPress={()=>go('login')}/>}</>}
    {screen==='menu'&&<>{topBar('Pre-order Food','home',true)}<ScrollView contentContainerStyle={[a.content,{paddingTop:8}]} showsVerticalScrollIndicator={false}>
      {restaurantCard(true)}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:9,paddingVertical:16}}>{catalog.categories.map(c=><Pressable accessibilityRole="button" accessibilityState={{selected:category===c}} key={c} onPress={()=>setCategory(c)}>{category===c?<View style={[a.chip,a.chipSelected]}><Text style={a.chipActive}>{c}</Text></View>:<View style={[a.chip,a.chipOutline]}><Text style={{color:colors.ink,fontSize:13}}>{c}</Text></View>}</Pressable>)}</ScrollView>
      <Text style={[s.h2,{marginTop:7,marginBottom:15,paddingLeft:4}]}>Food Menu</Text>
      <View style={{gap:8}}>{menu.filter(i=>category==='All Items'||i.category===category).map(item=><Card key={item.id} style={a.foodCard}><Asset name={item.image} style={a.foodImage}/><View style={{flex:1,alignSelf:'stretch',paddingTop:8,justifyContent:'space-between',paddingBottom:8}}><Text style={[s.h3,{fontSize:16}]}>{item.name}</Text><Text style={s.muted}>{item.description}</Text><View style={s.between}><Text style={[s.body,{fontSize:17}]}>{money(item.price)}</Text>{item.available?<View style={a.stepper}><Pressable accessibilityLabel={`Remove one ${item.name}`} onPress={()=>step(item.id,-1)} style={a.minus}><Icon name="remove" size={18}/></Pressable><Text style={[s.h3,{minWidth:18,textAlign:'center'}]}>{cart[item.id]??0}</Text><Pressable accessibilityLabel={`Add one ${item.name}`} onPress={()=>step(item.id,1)}><View style={a.plus}><Icon name="add" size={18} color="white"/></View></Pressable></View>:<Text style={s.muted}>Unavailable</Text>}</View></View></Card>)}</View>
      <Pressable onPress={()=>session?openSheet('summary'):requireSignIn('menu')} style={{marginTop:24}}><Card style={{padding:15}}><View style={s.row}><Icon name="cart-outline" color={colors.primary} size={25}/><View style={{flex:1}}><Text style={s.h3}>Order Summary</Text><Text style={s.muted}>{count} {count===1?'item':'items'}</Text></View><View style={{borderLeftWidth:1,borderColor:colors.line,paddingLeft:24,alignItems:'center',gap:3}}><Text style={s.muted}>Total</Text><Text style={[s.h2,{color:colors.primary,fontSize:20}]}>{money(total)}</Text></View><Icon name="chevron-forward" size={20} color={colors.ink}/></View></Card></Pressable>
      <View style={{marginTop:18}}><Button title={session?'Review Pre-order':'Sign in to pre-order'} disabled={Boolean(session&&count===0)||busy} onPress={()=>session?openSheet('summary'):requireSignIn('menu')}/></View>
      <Text style={[s.muted,{fontSize:11,textAlign:'center',marginTop:12}]}>Pay at the restaurant · Pre-orders don’t reserve a queue position</Text>
    </ScrollView></>}
    {screen==='queue'&&<>{topBar('Your Queue')}<ScrollView contentContainerStyle={a.content}>
      {restaurantCard(true)}<View style={{marginVertical:24}}>{stats()}</View>
      {entry?<Card><View style={s.between}><Text style={s.h2}>You’re on the list!</Text><Status value={entry.status}/></View><Text style={[s.body,{marginVertical:16}]}>{entry.name}, your table for {entry.partySize} is getting closer. We’ll keep your position updated here.</Text><View style={s.divider}/><Text style={[s.muted,{marginTop:10}]}>Stay in the physical line. QR registration confirms access at the time of scanning, not continuous presence.</Text><Text style={[s.muted,{marginTop:10}]}>{Math.max(0,(entry.position??1)-1)} ahead of you</Text><Text style={[s.muted,{marginTop:10}]}>Reference · {entry.id.slice(0,8).toUpperCase()}</Text></Card>:<Empty icon="people-outline" title="Your next table awaits" body="Scan the restaurant’s on-site QR code to join. Your place and estimated wait will appear here."/>}
      {!entry&&<Button title="Scan & Join Queue" icon="qr-code-outline" onPress={()=>go('scan')}/>}
      <View style={{marginTop:24}}><Button title="Order while you wait" outline icon="restaurant-outline" onPress={()=>go('menu')}/></View>
      {entries.filter(e=>e.restaurantId===restaurantId&&e.status!=='Waiting').map(e=><Card key={e.id} style={{marginTop:16}}><Text style={s.h3}>Previous visit</Text><Text style={s.body}>{e.name} · {e.status}</Text></Card>)}
    </ScrollView>{bottomNav(screen,go)}</>}
    {screen==='restaurants'&&<>{topBar('Find Restaurants',session?'home':'login')}<ScrollView contentContainerStyle={a.content}><Heading title="Good food. Less waiting." subtitle="Browse our Thimphu demo locations and review their wait before joining."/><Text style={[s.muted,{marginVertical:15}]}>Sample distances · Location services are not enabled</Text><View style={{gap:17}}>{restaurants.map(r=><Pressable key={r.id} accessibilityRole="button" accessibilityLabel={`View ${r.name}`} onPress={()=>selectRestaurant(r)}><Card style={{padding:0,overflow:'hidden'}}><Asset name={r.image} style={{width:'100%',height:145}}/><View style={{padding:18,gap:12}}><View style={s.between}><Text style={s.h2}>{r.name}</Text><Icon name="chevron-forward"/></View><Text style={s.body}>{r.cuisine} · {r.city} · {r.distance}</Text><View style={s.between}><Status value={r.accepting?'Accepting guests':'Queue unavailable'}/><Text style={[s.h3,{color:colors.primary}]}>{waitLabel(r.estimatedWait)}</Text></View><Text style={s.muted}>{r.queueLength} in queue · {r.open}–{r.close} · Wait is an estimate</Text></View></Card></Pressable>)}</View></ScrollView></>}
    {screen==='orders'&&<>{topBar('Your Pre-orders')}<ScrollView contentContainerStyle={a.content}><Heading title="Something delicious is coming" subtitle="Follow your order from the kitchen to collection."/><View style={{gap:15,marginTop:23}}>{currentOrders.map(o=>orderCard(o))}</View>{!currentOrders.length&&<Empty icon="receipt-outline" title="No pre-orders yet" body="Choose something from the menu. We’ll take care of the rest."/>}<View style={{marginTop:20}}><Button title="Browse the menu" icon="restaurant-outline" onPress={()=>go('menu')}/></View></ScrollView>{bottomNav('menu',go)}</>}
    {screen==='profile'&&<>{topBar('Your Profile')}<ScrollView contentContainerStyle={a.content}><View style={{alignItems:'center',gap:12,marginVertical:20}}><View style={[s.iconCircle,{width:80,height:80}]}><Icon name="person-outline" size={40}/></View><Text style={s.h1}>{name||'Hello, food lover'}</Text><Text style={s.muted}>A little less waiting. A little more living.</Text></View><Card style={{gap:18}}><Field label="Your name" value={name} onChangeText={setName} placeholder="What should we call you?"/><Text style={s.muted}>Your name helps staff find you in the queue. Your queue and pre-orders are linked to your account.</Text></Card><View style={{gap:12,marginTop:20}}><Button title="My pre-orders" outline icon="receipt-outline" onPress={()=>go('orders')}/><Button title="Scan another restaurant" outline icon="qr-code-outline" onPress={()=>go('scan')}/><Button title="Sign out" outline icon="log-out-outline" disabled={busy} onPress={logout}/><Pressable style={{alignItems:'center',padding:12}} onPress={()=>openSheet('help')}><Text style={[s.body,{color:colors.primary}]}>Need a hand?</Text></Pressable></View></ScrollView>{bottomNav(screen,go)}</>}
    {screen==='staff'&&staff&&<><View style={a.topBar}><Logo/><Text style={[s.label,{color:colors.primary}]}>{staff.user.role==='manager'?'Manager Workspace':staff.user.role==='kitchen'?'Kitchen Workspace':'Staff Workspace'}</Text></View><ScrollView contentContainerStyle={a.content}><View style={s.between}><View><Text style={s.h2}>{dashboard?.restaurant.name??restaurant.name}</Text><Text style={s.muted}>{staff.user.name}</Text></View><Pressable accessibilityLabel="Sign out" disabled={busy} onPress={logout}><Icon name="log-out-outline"/></Pressable></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:9,paddingVertical:20}}>{(staff.user.role==='kitchen'?['Kitchen']:['Queue','Kitchen',...(staff.user.role==='manager'?['Settings','Menu','Reports','API keys']:[])]).map(t=><Pressable key={t} style={[a.chip,staffTab===t?{backgroundColor:colors.primary}:a.chipOutline]} onPress={()=>setStaffTab(t)}><Text style={{color:staffTab===t?'white':colors.ink,fontWeight:'600'}}>{t}</Text></Pressable>)}</ScrollView>
      {staffTab==='Queue'&&<View style={{gap:15}}><Card><View style={s.between}><Text style={s.h3}>Active queue</Text><Text style={[s.h2,{color:colors.primary}]}>{dashboard?.entries.length??0} guests</Text></View><Text style={s.muted}>Estimated new arrival wait · {waitLabel(dashboard?.restaurant.estimatedWait)}</Text></Card>{dashboard?.entries.map(e=><Card key={e.id} style={{gap:13}}><View style={s.between}><Text style={s.h3}>#{String(e.position).padStart(2,'0')} · {e.name}</Text><Text style={s.muted}>{e.partySize} guests</Text></View><Text style={s.muted}>Estimated wait · {waitLabel(e.estimatedWait)}</Text>{dashboard.orders.filter(order=>order.queueEntryId===e.id).map(order=><Text key={order.id} style={s.body}>Order #{order.id.slice(0,6).toUpperCase()} · {order.status} · {order.collectionTime}{'\n'}{order.items.map(item=>`${item.quantity} × ${item.name}`).join(', ')}</Text>)}<View style={[s.row,{flexWrap:'wrap'}]}><Button small title="Served" disabled={busy} onPress={()=>staffAction(`/entries/${e.id}`,{status:'Served',serviceMinutes:Number(actualServiceMinutes)})}/><Button small outline title="Absent" disabled={busy} onPress={()=>staffAction(`/entries/${e.id}`,{status:'Absent'})}/><Button small outline title="Move up" disabled={busy||(e.position??1)<=1} onPress={()=>staffAction(`/entries/${e.id}/position`,{position:(e.position??1)-1})}/></View></Card>)}<Field label="Actual service duration for next served guest (minutes)" value={actualServiceMinutes} onChangeText={setActualServiceMinutes} numeric/><Text style={s.muted}>Enter the measured service duration before marking Served. Staff can track guests manually if disconnected; updates require reconnection.</Text>{dashboard?.entries.length===0&&<Empty title="All caught up" body="New guests will appear here when they join."/>}</View>}
      {staffTab==='Kitchen'&&<View style={{gap:15}}>{dashboard?.orders.filter(o=>o.status!=='Completed').map(o=>orderCard(o,true))}{!dashboard?.orders.some(o=>o.status!=='Completed')&&<Empty icon="restaurant-outline" title="Kitchen is all clear" body="Incoming pre-orders will appear here automatically."/>}</View>}
      {staffTab==='Settings'&&<View style={{gap:18}}><Card style={{gap:17}}><Heading title="Service settings"/><Field label="Active service capacity" value={capacity} onChangeText={setCapacity} numeric/><View style={s.row}><View style={{flex:1}}><Field label="Opening (HH:MM)" value={opening} onChangeText={setOpening}/></View><View style={{flex:1}}><Field label="Closing (HH:MM)" value={closing} onChangeText={setClosing}/></View></View><Field label="Default service duration (minutes)" value={serviceMinutes} onChangeText={setServiceMinutes} numeric/><Button title="Save settings" disabled={busy} onPress={()=>staffAction(`/restaurants/${restaurantId}/settings`,{capacity:Number(capacity),open:opening,close:closing,defaultServiceMinutes:Number(serviceMinutes)})}/><Button title={dashboard?.restaurant.accepting?'Pause new registrations':'Reopen queue'} outline disabled={busy} onPress={()=>staffAction(`/restaurants/${restaurantId}/settings`,{accepting:!dashboard?.restaurant.accepting})}/></Card><Card style={{gap:14}}><Heading title="On-site QR code" subtitle="Generate a scannable code to display at your restaurant. Save it when generated. Rotating it invalidates previous codes."/>{qrInfo&&<>{qrInfo.image&&<Image source={{uri:qrInfo.image}} accessibilityLabel="Scannable restaurant QR code" style={{width:184,height:184,alignSelf:'center'}}/>}{qrInfo.code&&<Text selectable style={[s.body,{color:colors.primary}]}>{qrInfo.code}</Text>}<Text style={s.muted}>Expires {new Date(qrInfo.expiresAt).toLocaleString()}</Text></>}<Button outline title="Check current expiration" disabled={busy} onPress={()=>perform(async()=>{const info=await request<{expiresAt:string}>(`/restaurants/${restaurantId}/qr`,{token:staff.token});setQrInfo(previous=>previous?.expiresAt===info.expiresAt?previous:info);})}/><Button title="Rotate code (24 hours)" disabled={busy} onPress={()=>perform(async()=>setQrInfo(await request(`/restaurants/${restaurantId}/qr/rotate`,{token:staff.token,method:'POST',body:{}})))}/></Card></View>}
      {staffTab==='Menu'&&<View style={{gap:15}}>{menu.map(item=><MenuEditor key={item.id} item={item} busy={busy} save={body=>staffAction(`/restaurants/${restaurantId}/menu/${item.id}`,body)}/>)}</View>}
      {staffTab==='API keys'&&<ApiKeysScreen restaurantId={restaurantId} token={staff.token}/>}
      {staffTab==='Reports'&&<View style={{gap:18}}><Heading title="A clearer picture of your day" subtitle="Historical activity and a simple demand estimate."/><Field label="From (YYYY-MM-DD)" value={startDate} onChangeText={setStartDate}/><Field label="To (YYYY-MM-DD)" value={endDate} onChangeText={setEndDate}/><Button title="View report" disabled={busy} onPress={()=>perform(async()=>setReport(await request(`/restaurants/${restaurantId}/reports?start=${encodeURIComponent(startDate)}&end=${encodeURIComponent(endDate)}`,{token:staff.token})))}/>{report&&(report.empty?<Empty title="No data" body="There is no activity in this date range."/>:<><Card style={{gap:13}}><Text style={s.h2}>Activity overview</Text><Metric label="Customers" value={String(report.customerCount)}/><Metric label="Pre-orders" value={String(report.orderCount)}/><Metric label="Average actual wait" value={waitLabel(report.averageWait)}/><Metric label={report.demand.label} value={String(report.demand.value)}/><Text style={s.muted}>{report.demand.method}</Text></Card><Card style={{gap:13}}><Text style={s.h2}>Popular items</Text>{report.popularItems.map(i=><Metric key={i.name} label={i.name} value={String(i.quantity)}/>)}{report.popularItems.length===0&&<Text style={s.muted}>No orders in this period</Text>}</Card><Card style={{gap:13}}><Text style={s.h2}>Arrivals by hour</Text>{[...report.peakPeriods].sort((a,b)=>b.count-a.count).map(p=><Metric key={p.hour} label={`${p.hour}:00 · restaurant time`} value={`${p.count} guests`}/>)}</Card></>)}</View>}
    </ScrollView></>}
    {busy&&<View pointerEvents="none" style={a.loading}><ActivityIndicator color={colors.primary}/></View>}
  </View></SafeAreaView>
  <Modal visible={camera||sheet!==null} transparent presentationStyle="overFullScreen" animationType="slide"
    onRequestClose={()=>{if(!busy){setCamera(false);setSheet(null);}}}>
    {camera ? <View style={{flex:1,backgroundColor:colors.camera}}>
      <StatusBar style="light"/>
      {permission?.granted&&<CameraView style={{flex:1}} barcodeScannerSettings={{barcodeTypes:['qr']}}
        onBarcodeScanned={({data})=>{
          if(scanLock.current||busy)return;
          scanLock.current=true;
          perform(async()=>{
            try{await verify(data);}
            catch(error){setCamera(false);throw error;}
          });
        }}/>}
      <SafeAreaView style={a.cameraOverlay}>
        <View style={s.between}>
          <Text style={[s.h2,{color:colors.surface}]}>Scan restaurant QR</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close camera" disabled={busy} hitSlop={10} onPress={()=>setCamera(false)}>
            <Icon name="close" color={colors.surface} size={30}/>
          </Pressable>
        </View>
        <View style={a.cameraFrame}/>
        <Text style={{color:colors.surface,textAlign:'center'}}>{busy?'Verifying restaurant…':'Align the restaurant QR code within the frame'}</Text>
      </SafeAreaView>
    </View> : <KeyboardAvoidingView style={a.modalShade} behavior={Platform.OS==='ios'?'padding':undefined}>
    <Pressable style={StyleSheet.absoluteFill} onPress={()=>{if(!busy)setSheet(null);}}/><SafeAreaView edges={['bottom']} style={a.modalWrap}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={a.modalContent}><View style={a.modalHandle}/><View style={s.between}><Text style={s.h2}>{({manual:'Enter restaurant code',join:'Join the queue',summary:'Your order summary',help:'A little help',notifications:'Your updates'})[sheet??'help']}</Text><Pressable accessibilityLabel="Close dialog" disabled={busy} onPress={()=>setSheet(null)} hitSlop={12}><Icon name="close" color={colors.ink}/></Pressable></View>
    {error!==''&&<Text accessibilityRole="alert" style={a.errorText}>{error}</Text>}
    {sheet==='manual'&&<><Text style={s.body}>Enter the code displayed at {restaurant.name}. This confirms access to on-site registration.</Text><Field label="Restaurant code" value={code} onChangeText={setCode} placeholder="e.g. GARDEN-2026"/><Button title={busy?'Checking…':'Verify restaurant'} disabled={busy||!code.trim()} icon="arrow-forward" onPress={()=>perform(()=>verify(code))}/><Text style={s.muted}>Demo code: GARDEN-2026 for The Garden Bistro, or MOUNTAIN-2026 for Mountain Café. Choose the restaurant before entering its code.</Text><Button outline title="Choose another restaurant" onPress={()=>go('restaurants')}/></>}
    {sheet==='join'&&<><Text style={s.body}>{restaurant.name} · Estimated wait: {waitLabel(restaurant.estimatedWait)}</Text><Field label="Your name" value={name} onChangeText={setName} placeholder="Name for your table"/><Field label="Number of guests" value={party} onChangeText={setParty} numeric/><Text style={s.muted}>Stay in the physical queue. Scanning confirms access at registration, not continuous presence. Staff may mark absent guests.</Text><Button title={busy?'Joining…':'Confirm & join queue'} disabled={busy||!name.trim()} icon="people-outline" onPress={join}/></>}
    {sheet==='summary'&&<><Text style={s.body}>{restaurant.name}</Text>{selectedItems.map(i=><View style={s.between} key={i.id}><Text style={s.body}>{cart[i.id]} × {i.name}</Text><Text style={s.h3}>{money(i.price*cart[i.id])}</Text></View>)}<View style={s.divider}/><View style={s.between}><Text style={s.h2}>Total</Text><Text style={[s.h2,{color:colors.primary}]}>{money(total)}</Text></View><Field label="Collection time estimate (HH:MM)" value={collection} onChangeText={setCollection} placeholder="12:30"/><Text style={s.muted}>Restaurant hours: {restaurant.open}–{restaurant.close} ({restaurant.timezone}). Pay on collection. A pre-order does not reserve a queue position.</Text><Button title={busy?'Submitting…':'Confirm pre-order'} icon="checkmark" disabled={busy||count===0} onPress={submit}/></>}
    {sheet==='help'&&<><Text style={s.body}>1. Choose a restaurant and review its estimated wait.</Text><Text style={s.body}>2. Scan its on-site QR code, or enter the code shown at the restaurant.</Text><Text style={s.body}>3. Join the queue and stay in line. Your position updates automatically.</Text><Text style={s.body}>4. Pre-order while you wait, then pay when you collect.</Text><Button title="Browse restaurants" onPress={()=>go('restaurants')}/></>}
    {sheet==='notifications'&&<>{currentOrders.filter(o=>o.status==='Ready').map(o=><Card key={o.id}><Text style={s.h3}>Your food is ready! 🍽️</Text><Text style={s.body}>Order #{o.id.slice(0,6).toUpperCase()} is ready for collection.</Text></Card>)}{entry&&<Card><Text style={s.h3}>{entry.position===1?'You’re next!':'Your place is saved'}</Text><Text style={s.body}>Position {entry.position} · Estimated wait {waitLabel(entry.estimatedWait)}</Text></Card>}{!entry&&!currentOrders.some(o=>o.status==='Ready')&&<Empty icon="notifications-outline" title="You’re all caught up" body="Queue and order updates will appear here."/>}</>}
    </ScrollView></SafeAreaView></KeyboardAvoidingView>}
  </Modal>
  </View>;
}

function Metric({label,value}:{label:string;value:string}){return <View style={s.between}><Text style={[s.body,{flex:1}]}>{label}</Text><Text style={[s.h3,{color:colors.primary}]}>{value}</Text></View>;}
function MenuEditor({item,busy,save}:{item:MenuItem;busy:boolean;save:(body:unknown)=>void}){
  const [name,setName]=useState(item.name);const [price,setPrice]=useState(String(item.price));
  return <Card style={{gap:14}}><View style={s.row}><Asset name={item.image} style={{height:65,width:75,borderRadius:14}}/><Text style={s.h3}>{item.name}</Text></View><Field label="Product name" value={name} onChangeText={setName}/><Field label="Price" value={price} onChangeText={setPrice} numeric/><View style={s.row}><Button small title="Save" disabled={busy} onPress={()=>save({name,price:Number(price)})}/><Button small outline title={item.available?'Set unavailable':'Make available'} disabled={busy} onPress={()=>save({available:!item.available})}/></View></Card>;
}
function bottomNav(screen:Screen,go:(value:Screen)=>void){
  const tabs:{title:string;screen:Screen;icon:IconName;active:IconName}[]=[{title:'Home',screen:'home',icon:'home-outline',active:'home'},{title:'Order',screen:'menu',icon:'restaurant-outline',active:'restaurant'},{title:'Queue',screen:'queue',icon:'people-outline',active:'people'},{title:'Profile',screen:'profile',icon:'person-outline',active:'person'}];
  return <View style={a.nav}>{tabs.map(t=><Pressable key={t.title} accessibilityRole="tab" accessibilityState={{selected:screen===t.screen}} onPress={()=>go(t.screen)} style={[a.navItem,screen===t.screen&&a.navActive]}><Icon name={screen===t.screen?t.active:t.icon} color={screen===t.screen?colors.primary:colors.muted} size={24}/><Text style={{fontSize:12,color:screen===t.screen?colors.primary:colors.body,fontWeight:screen===t.screen?'700':'400'}}>{t.title}</Text></Pressable>)}</View>;
}
export default function App(){return <SafeAreaProvider><Application/></SafeAreaProvider>;}

const a=StyleSheet.create({
  root:{flex:1,backgroundColor:colors.background},safe:{flex:1},shell:{flex:1,width:'100%',maxWidth:widthLimit,alignSelf:'center'},content:{paddingHorizontal:18,paddingTop:18,paddingBottom:26},scanContent:{paddingHorizontal:29,paddingTop:23},
  topBar:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',height:71,paddingHorizontal:24},pageTitle:{fontSize:20,fontWeight:'700',color:colors.ink,letterSpacing:-.5},cartBadge:{position:'absolute',right:-6,top:-6,backgroundColor:colors.primary,borderRadius:12,minWidth:19,height:19,alignItems:'center',justifyContent:'center'},cartBadgeText:{color:'white',fontSize:11,fontWeight:'700'},
  help:{flexDirection:'row',alignItems:'center',gap:4,borderWidth:1,borderColor:colors.line,backgroundColor:colors.soft,borderRadius:20,paddingHorizontal:10,paddingVertical:6},scanner:{minHeight:168,backgroundColor:colors.primary,borderRadius:16,alignItems:'center',justifyContent:'center',gap:12},scanHint:{fontSize:16,fontWeight:'700',color:colors.surface},orLine:{height:1,backgroundColor:colors.line,flex:1},findButton:{minHeight:48,flexDirection:'row',alignItems:'center',gap:10,borderWidth:1,borderColor:colors.line,borderRadius:24,paddingHorizontal:20,marginTop:17,backgroundColor:colors.background},
  profileIcon:{height:35,width:35,borderRadius:18,backgroundColor:colors.soft,alignItems:'center',justifyContent:'center'},notificationDot:{position:'absolute',right:0,top:0,width:8,height:8,borderRadius:5,backgroundColor:'#fa5868'},hero:{height:158,borderRadius:22,overflow:'hidden'},heroShade:{position:'absolute',left:0,right:0,bottom:0,padding:14,paddingTop:35,flexDirection:'row',alignItems:'center',gap:12},heroIcon:{width:45,height:45,borderRadius:23,backgroundColor:'white',alignItems:'center',justifyContent:'center'},heroTitle:{fontSize:20,fontWeight:'700',color:'white',letterSpacing:-.5},heroSub:{fontSize:12,color:'white'},stats:{flexDirection:'row',gap:10},stat:{flex:1,padding:13,backgroundColor:colors.background,minHeight:89},statIcon:{width:31,height:31,borderRadius:18,backgroundColor:colors.soft,alignItems:'center',justifyContent:'center'},statLabel:{fontSize:10.5,color:colors.body,marginBottom:6},statValue:{fontSize:27,fontWeight:'700',color:colors.ink,letterSpacing:-.7},nav:{flexDirection:'row',marginHorizontal:18,marginBottom:9,padding:6,borderRadius:22,backgroundColor:'white',shadowColor:colors.ink,shadowOpacity:.1,shadowRadius:15,shadowOffset:{width:0,height:2},elevation:2},navItem:{flex:1,alignItems:'center',justifyContent:'center',gap:5,paddingVertical:9,borderRadius:16},navActive:{backgroundColor:colors.soft},
  restaurantThumb:{width:83,height:69,borderRadius:17},chip:{paddingHorizontal:16,minHeight:36,borderRadius:22,alignItems:'center',justifyContent:'center'},chipSelected:{backgroundColor:colors.primary},chipOutline:{backgroundColor:colors.background,borderWidth:1,borderColor:colors.line},chipActive:{fontSize:13,color:'white',fontWeight:'600'},foodCard:{padding:6,flexDirection:'row',alignItems:'center',gap:12,borderRadius:21,minHeight:90},foodImage:{width:96,height:77,borderRadius:16},stepper:{flexDirection:'row',alignItems:'center',gap:6,padding:2,borderWidth:1,borderColor:colors.line,borderRadius:17},minus:{width:27,height:27,borderRadius:14,backgroundColor:colors.soft,alignItems:'center',justifyContent:'center'},plus:{backgroundColor:colors.primary,width:27,height:27,borderRadius:12,alignItems:'center',justifyContent:'center'},
  modalShade:{flex:1,backgroundColor:'#102A2266',justifyContent:'flex-end'},modalWrap:{width:'100%',maxWidth:widthLimit,alignSelf:'center',maxHeight:'92%',backgroundColor:colors.surface,borderTopLeftRadius:29,borderTopRightRadius:29},modalContent:{padding:25,gap:20,paddingTop:12,paddingBottom:28},modalHandle:{height:4,width:42,backgroundColor:colors.line,alignSelf:'center',borderRadius:5,marginBottom:5},error:{marginHorizontal:18,padding:12,backgroundColor:'#fff0f2',borderRadius:13,flexDirection:'row',alignItems:'center',gap:10},errorText:{color:'#ab3045',fontSize:14,lineHeight:21,flexShrink:1},toast:{backgroundColor:colors.soft,marginHorizontal:18,padding:12,borderRadius:13,flexDirection:'row',gap:8,alignItems:'center'},connection:{backgroundColor:'#fff3df',paddingHorizontal:12,paddingVertical:8,flexDirection:'row',gap:7,alignItems:'center',justifyContent:'center'},connectionText:{fontSize:11,color:'#925515',flexShrink:1},loading:{position:'absolute',top:8,alignSelf:'center',backgroundColor:'white',padding:8,borderRadius:20},cameraOverlay:{position:'absolute',top:0,bottom:0,left:0,right:0,padding:28,justifyContent:'space-between',paddingBottom:80},cameraFrame:{width:'76%',maxWidth:260,aspectRatio:1,borderWidth:3,borderColor:colors.soft,borderRadius:28,alignSelf:'center'}
});

