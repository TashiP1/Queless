import { Pressable, ScrollView, Text, View } from 'react-native';
import { appStyles as a } from '../../components/appStyles';
import { Asset, Button, Card, colors, Empty, Field, Heading, Icon, Logo, money, s, Status } from '../../components/ui';
import catalog from '../../../../shared/catalog.json';
import { BottomNav, OrderCard, QueueStats, RestaurantCard, TopBar, waitLabel } from '../../components/appViews';
import { Entry, MenuItem, Order, Restaurant, Screen } from '../../types';
type Go=(screen:Screen)=>void;

export function ScanScreen({ restaurant, beginCamera, openHelp, openManual, go }: { restaurant:Restaurant; beginCamera:()=>void; openHelp:()=>void; openManual:()=>void; go:Go }) {
  return <ScrollView contentContainerStyle={[a.content,a.scanContent]} showsVerticalScrollIndicator={false}>
      <View style={[s.between,{marginBottom:23}]}><View style={{flex:1,alignItems:'center',paddingLeft:46}}><Logo/></View><Pressable style={a.help} onPress={openHelp}><Icon name="help-circle-outline" size={18}/><Text style={{color:colors.primary,fontSize:13}}>Help</Text></Pressable></View>
      <Text style={[s.h1,{textAlign:'center',fontSize:24,marginTop:8}]}>Scan Restaurant QR Code</Text>
      <Text style={[s.body,{textAlign:'center',marginTop:8,marginBottom:24}]}>Scan the QR code displayed at {restaurant.name} to join its queue.</Text>
      <Pressable accessibilityRole="button" onPress={beginCamera} style={a.scanner}>
        <Icon name="qr-code-outline" color={colors.surface} size={62}/>
        <Text style={a.scanHint}>Open camera</Text>
      </Pressable>
      <View style={[s.row,{marginVertical:22}]}><View style={a.orLine}/><Text style={s.body}>OR</Text><View style={a.orLine}/></View>
      <Button title="Enter Code Manually" icon="keypad-outline" outline onPress={openManual}/>
      <Pressable style={a.findButton} onPress={()=>go('restaurants')}><Icon name="location-outline"/><Text style={[s.h3,{fontSize:15,flex:1}]}>Find Restaurants Near Me</Text><Icon name="chevron-forward" color={colors.ink} size={20}/></Pressable>
      <Pressable onPress={()=>go('home')} style={{alignItems:'center',paddingTop:16}}><Text style={[s.muted,{color:colors.primary}]}>Explore the menu first →</Text></Pressable>
    </ScrollView>;
}

export function HomeScreen({ restaurant, entry, currentOrders, signedIn, go, openUpdates, join }: { restaurant:Restaurant; entry?:Entry; currentOrders:Order[]; signedIn:boolean; go:Go; openUpdates:()=>void; join:()=>void }) {
  return <><ScrollView contentContainerStyle={a.content} showsVerticalScrollIndicator={false}>
      <View style={[s.between,{marginBottom:25}]}><Logo/><View style={[s.row,{gap:18}]}><Pressable accessibilityLabel="Notifications" onPress={openUpdates}><Icon name="notifications-outline" color={colors.ink}/>{currentOrders.some(o=>o.status==='Ready')&&<View style={a.notificationDot}/>}</Pressable><Pressable accessibilityLabel="Profile" onPress={()=>go('profile')} style={a.profileIcon}><Icon name="person-outline"/></Pressable></View></View>
      <RestaurantCard restaurant={restaurant} onPress={()=>go('restaurants')}/>
      <View style={{paddingHorizontal:7,marginTop:18,marginBottom:23}}><Heading title="Welcome to QueueLess 👋" subtitle="Join a queue, pre-order your meal, and enjoy a smoother dining experience."/></View>
      <View style={{gap:10}}>
        <Button title={entry?'View Queue':'Join Queue'} onPress={join}/>
        <Button title="Pre-order Food" icon="restaurant-outline" outline onPress={()=>go('menu')}/>
      </View>
      <View style={{marginTop:18}}><QueueStats restaurant={restaurant} entry={entry}/></View><Text style={[s.body,{marginVertical:12}]}>{restaurant.queueLength} waiting · Open {restaurant.open}–{restaurant.close}</Text>
      <Card style={{marginTop:0,borderTopWidth:0,borderTopLeftRadius:0,borderTopRightRadius:0,padding:17}}><View style={[s.row,{alignItems:'flex-start'}]}><View style={[s.dot,{backgroundColor:colors.success,marginTop:5,width:14,height:14,borderRadius:8}]}/><View style={{flex:1,gap:4}}><Text style={s.h3}>Queue Status: <Text style={{color:colors.primary}}>{entry?'Waiting':'Ready to join'}</Text></Text><Text style={s.muted}>{entry?'You’ll see updates here when it’s your turn.':'Scan the restaurant QR code to save your place.'}</Text></View></View></Card>
    </ScrollView>{signedIn?<BottomNav screen="home" go={go}/>:<Button title="Sign in or create an account" outline onPress={()=>go('login')}/>}</>;
}

export function MenuScreen({ restaurant, menu, cart, category, setCategory, step, count, total, signedIn, busy, go, reviewOrder }: { restaurant:Restaurant; menu:MenuItem[]; cart:Record<string,number>; category:string; setCategory:(value:string)=>void; step:(id:string,delta:number)=>void; count:number; total:number; signedIn:boolean; busy:boolean; go:Go; reviewOrder:()=>void }) {
  const categories = [...new Set([...catalog.categories, ...menu.map(item => item.category)])];
  return <><TopBar title="Pre-order Food" onBack={()=>go('home')} cart={{count,onPress:reviewOrder}}/><ScrollView contentContainerStyle={[a.content,{paddingTop:8}]} showsVerticalScrollIndicator={false}>
      <RestaurantCard restaurant={restaurant} onPress={()=>go('restaurants')} compact/>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:9,paddingVertical:16}}>{categories.map(c=><Pressable accessibilityRole="button" accessibilityState={{selected:category===c}} key={c} onPress={()=>setCategory(c)}>{category===c?<View style={[a.chip,a.chipSelected]}><Text style={a.chipActive}>{c}</Text></View>:<View style={[a.chip,a.chipOutline]}><Text style={{color:colors.ink,fontSize:13}}>{c}</Text></View>}</Pressable>)}</ScrollView>
      <Text style={[s.h2,{marginTop:7,marginBottom:15,paddingLeft:4}]}>Food Menu</Text>
      <View style={{gap:8}}>{menu.filter(i=>category==='All Items'||i.category===category).map(item=><Card key={item.id} style={a.foodCard}><Asset name={item.image} style={a.foodImage}/><View style={{flex:1,alignSelf:'stretch',paddingTop:8,justifyContent:'space-between',paddingBottom:8}}><Text style={[s.h3,{fontSize:16}]}>{item.name}</Text><Text style={s.muted}>{item.description}</Text><View style={s.between}><Text style={[s.body,{fontSize:17}]}>{money(item.price)}</Text>{item.available?<View style={a.stepper}><Pressable accessibilityLabel={`Remove one ${item.name}`} onPress={()=>step(item.id,-1)} style={a.minus}><Icon name="remove" size={18}/></Pressable><Text style={[s.h3,{minWidth:18,textAlign:'center'}]}>{cart[item.id]??0}</Text><Pressable accessibilityLabel={`Add one ${item.name}`} onPress={()=>step(item.id,1)}><View style={a.plus}><Icon name="add" size={18} color="white"/></View></Pressable></View>:<Text style={s.muted}>Unavailable</Text>}</View></View></Card>)}</View>
      <Pressable onPress={reviewOrder} style={{marginTop:24}}><Card style={{padding:15}}><View style={s.row}><Icon name="cart-outline" color={colors.primary} size={25}/><View style={{flex:1}}><Text style={s.h3}>Order Summary</Text><Text style={s.muted}>{count} {count===1?'item':'items'}</Text></View><View style={{borderLeftWidth:1,borderColor:colors.line,paddingLeft:24,alignItems:'center',gap:3}}><Text style={s.muted}>Total</Text><Text style={[s.h2,{color:colors.primary,fontSize:20}]}>{money(total)}</Text></View><Icon name="chevron-forward" size={20} color={colors.ink}/></View></Card></Pressable>
      <View style={{marginTop:18}}><Button title={signedIn?'Review Pre-order':'Sign in to pre-order'} disabled={Boolean(signedIn&&count===0)||busy} onPress={reviewOrder}/></View>
      <Text style={[s.muted,{fontSize:11,textAlign:'center',marginTop:12}]}>Pay at the restaurant · Pre-orders don’t reserve a queue position</Text>
    </ScrollView></>;
}

export function QueueScreen({ restaurant, entries, entry, go }: { restaurant:Restaurant; entries:Entry[]; entry?:Entry; go:Go }) {
  return <><TopBar title="Your Queue" onBack={()=>go('home')}/><ScrollView contentContainerStyle={a.content}>
      <RestaurantCard restaurant={restaurant} onPress={()=>go('restaurants')} compact/><View style={{marginVertical:24}}><QueueStats restaurant={restaurant} entry={entry}/></View>
      {entry?<Card><View style={s.between}><Text style={s.h2}>You’re on the list!</Text><Status value={entry.status}/></View><Text style={[s.body,{marginVertical:16}]}>{entry.name}, your table for {entry.partySize} is getting closer. We’ll keep your position updated here.</Text><View style={s.divider}/><Text style={[s.muted,{marginTop:10}]}>Stay in the physical line. QR registration confirms access at the time of scanning, not continuous presence.</Text><Text style={[s.muted,{marginTop:10}]}>{Math.max(0,(entry.position??1)-1)} ahead of you</Text><Text style={[s.muted,{marginTop:10}]}>Reference · {entry.id.slice(0,8).toUpperCase()}</Text></Card>:<Empty icon="people-outline" title="Your next table awaits" body="Scan the restaurant’s on-site QR code to join. Your place and estimated wait will appear here."/>}
      {!entry&&<Button title="Scan & Join Queue" icon="qr-code-outline" onPress={()=>go('scan')}/>}
      <View style={{marginTop:24}}><Button title="Order while you wait" outline icon="restaurant-outline" onPress={()=>go('menu')}/></View>
      {entries.filter(e=>e.restaurantId===restaurant.id&&e.status!=='Waiting').map(e=><Card key={e.id} style={{marginTop:16}}><Text style={s.h3}>Previous visit</Text><Text style={s.body}>{e.name} · {e.status}</Text></Card>)}
    </ScrollView><BottomNav screen="queue" go={go}/></>;
}

export function OrdersScreen({ currentOrders, go }: { currentOrders:Order[]; go:Go }) {
  return <><TopBar title="Your Pre-orders" onBack={()=>go('home')}/><ScrollView contentContainerStyle={a.content}><Heading title="Something delicious is coming" subtitle="Follow your order from the kitchen to collection."/><View style={{gap:15,marginTop:23}}>{currentOrders.map(o=><OrderCard key={o.id} order={o}/>)}</View>{!currentOrders.length&&<Empty icon="receipt-outline" title="No pre-orders yet" body="Choose something from the menu. We’ll take care of the rest."/>}<View style={{marginTop:20}}><Button title="Browse the menu" icon="restaurant-outline" onPress={()=>go('menu')}/></View></ScrollView><BottomNav screen="menu" go={go}/></>;
}

export function ProfileScreen({ name, setName, busy, logout, go, openHelp }: { name:string; setName:(name:string)=>void; busy:boolean; logout:()=>void; go:Go; openHelp:()=>void }) {
  return <><TopBar title="Your Profile" onBack={()=>go('home')}/><ScrollView contentContainerStyle={a.content}><View style={{alignItems:'center',gap:12,marginVertical:20}}><View style={[s.iconCircle,{width:80,height:80}]}><Icon name="person-outline" size={40}/></View><Text style={s.h1}>{name||'Hello, food lover'}</Text><Text style={s.muted}>A little less waiting. A little more living.</Text></View><Card style={{gap:18}}><Field label="Your name" value={name} onChangeText={setName} placeholder="What should we call you?"/><Text style={s.muted}>Your name helps staff find you in the queue. Your queue and pre-orders are linked to your account.</Text></Card><View style={{gap:12,marginTop:20}}><Button title="My pre-orders" outline icon="receipt-outline" onPress={()=>go('orders')}/><Button title="Scan another restaurant" outline icon="qr-code-outline" onPress={()=>go('scan')}/><Button title="Sign out" outline icon="log-out-outline" disabled={busy} onPress={logout}/><Pressable style={{alignItems:'center',padding:12}} onPress={openHelp}><Text style={[s.body,{color:colors.primary}]}>Need a hand?</Text></Pressable></View></ScrollView><BottomNav screen="profile" go={go}/></>;
}
