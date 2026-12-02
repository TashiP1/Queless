import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { appStyles as a } from '../../components/appStyles';
import { Button, Card, colors, Empty, Field, Icon, money, s } from '../../components/ui';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import { waitLabel } from '../../components/appViews';
import { Entry, MenuItem, Order, Restaurant, Sheet } from '../../types';

type Input = { value: string; change: (value: string) => void };
type Props = {
  camera:boolean; cameraGranted:boolean; sheet:Sheet; busy:boolean; error:string;
  restaurant:Restaurant; entry?:Entry; currentOrders:Order[]; selectedItems:MenuItem[];
  cart:Record<string,number>; total:number; count:number;
  codeInput:Input; nameInput:Input; partyInput:Input; collectionInput:Input;
  closeDialog:()=>void; onScan:(value:string)=>void; verifyCode:()=>void;
  join:()=>void; submit:()=>void; browse:()=>void;
};
export default function CustomerDialogs({
  camera, cameraGranted, sheet, busy, error, restaurant, entry, currentOrders, selectedItems, cart, total, count,
  codeInput, nameInput, partyInput, collectionInput, closeDialog, onScan, verifyCode, join, submit, browse,
}: Props) {
  const {value:code,change:setCode}=codeInput;
  const {value:name,change:setName}=nameInput;
  const {value:party,change:setParty}=partyInput;
  const {value:collection,change:setCollection}=collectionInput;
  return <Modal visible={camera||sheet!==null} transparent presentationStyle="overFullScreen" animationType="slide"
    onRequestClose={()=>{if(!busy)closeDialog()}}>
    {camera ? <View style={{flex:1,backgroundColor:colors.camera}}>
      <StatusBar style="light"/>
      {cameraGranted&&<CameraView style={{flex:1}} barcodeScannerSettings={{barcodeTypes:['qr']}}
        onBarcodeScanned={({data})=>{
          onScan(data);
        }}/>}
      <SafeAreaView style={a.cameraOverlay}>
        <View style={s.between}>
          <Text style={[s.h2,{color:colors.surface}]}>Scan restaurant QR</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close camera" disabled={busy} hitSlop={10} onPress={closeDialog}>
            <Icon name="close" color={colors.surface} size={30}/>
          </Pressable>
        </View>
        <View style={a.cameraFrame}/>
        <Text style={{color:colors.surface,textAlign:'center'}}>{busy?'Verifying restaurant…':'Align the restaurant QR code within the frame'}</Text>
      </SafeAreaView>
    </View> : <KeyboardAvoidingView style={a.modalShade} behavior={Platform.OS==='ios'?'padding':undefined}>
    <Pressable style={StyleSheet.absoluteFill} onPress={()=>{if(!busy)closeDialog();}}/><SafeAreaView edges={['bottom']} style={a.modalWrap}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={a.modalContent}><View style={a.modalHandle}/><View style={s.between}><Text style={s.h2}>{({manual:'Enter restaurant code',join:'Join the queue',summary:'Your order summary',help:'A little help',notifications:'Your updates'})[sheet??'help']}</Text><Pressable accessibilityLabel="Close dialog" disabled={busy} onPress={()=>closeDialog()} hitSlop={12}><Icon name="close" color={colors.ink}/></Pressable></View>
    {error!==''&&<Text accessibilityRole="alert" style={a.errorText}>{error}</Text>}
    {sheet==='manual'&&<>
      <Text style={s.body}>Enter the current code displayed at {restaurant.name}. Ask staff if you can’t find it.</Text>
      <Field label="Restaurant code" value={code} onChangeText={setCode} placeholder="Enter the displayed code"/>
      <Button title={busy?'Checking…':'Verify restaurant'} disabled={busy||!code.trim()} icon="arrow-forward" onPress={verifyCode}/>
      <Button outline title="Choose another restaurant" onPress={browse}/>
    </>}
    {sheet==='join'&&<><Text style={s.body}>{restaurant.name} · Estimated wait: {waitLabel(restaurant.estimatedWait)}</Text><Field label="Your name" value={name} onChangeText={setName} placeholder="Name for your table"/><Field label="Number of guests" value={party} onChangeText={setParty} numeric/><Text style={s.muted}>Stay in the physical queue. Scanning confirms access at registration, not continuous presence. Staff may mark absent guests.</Text><Button title={busy?'Joining…':'Confirm & join queue'} disabled={busy||!name.trim()} icon="people-outline" onPress={join}/></>}
    {sheet==='summary'&&<><Text style={s.body}>{restaurant.name}</Text>{selectedItems.map(i=><View style={s.between} key={i.id}><Text style={s.body}>{cart[i.id]} × {i.name}</Text><Text style={s.h3}>{money(i.price*cart[i.id])}</Text></View>)}<View style={s.divider}/><View style={s.between}><Text style={s.h2}>Total</Text><Text style={[s.h2,{color:colors.primary}]}>{money(total)}</Text></View><Field label="Collection time estimate (HH:MM)" value={collection} onChangeText={setCollection} placeholder="12:30"/><Text style={s.muted}>Restaurant hours: {restaurant.open}–{restaurant.close} ({restaurant.timezone}). Pay on collection. A pre-order does not reserve a queue position.</Text><Button title={busy?'Submitting…':'Confirm pre-order'} icon="checkmark" disabled={busy||count===0} onPress={submit}/></>}
    {sheet==='help'&&<><Text style={s.body}>1. Choose a restaurant and review its estimated wait.</Text><Text style={s.body}>2. Scan its on-site QR code, or enter the code shown at the restaurant.</Text><Text style={s.body}>3. Join the queue and stay in line. Your position updates automatically.</Text><Text style={s.body}>4. Pre-order while you wait, then pay when you collect.</Text><Button title="Browse restaurants" onPress={browse}/></>}
    {sheet==='notifications'&&<>{currentOrders.filter(o=>o.status==='Ready').map(o=><Card key={o.id}><Text style={s.h3}>Your food is ready! 🍽️</Text><Text style={s.body}>Order #{o.id.slice(0,6).toUpperCase()} is ready for collection.</Text></Card>)}{entry&&<Card><Text style={s.h3}>{entry.position===1?'You’re next!':'Your place is saved'}</Text><Text style={s.body}>Position {entry.position} · Estimated wait {waitLabel(entry.estimatedWait)}</Text></Card>}{!entry&&!currentOrders.some(o=>o.status==='Ready')&&<Empty icon="notifications-outline" title="You’re all caught up" body="Queue and order updates will appear here."/>}</>}
    </ScrollView></SafeAreaView></KeyboardAvoidingView>}
  </Modal>;
}
