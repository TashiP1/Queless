import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Card, colors, Field, Icon, IconName, Logo, s } from './ui';

type Props = {
  email:string;
  password:string;
  busy:boolean;
  setEmail:(value:string)=>void;
  setPassword:(value:string)=>void;
  onLogin:()=>void;
  onRegister:(name:string)=>void;
  onBrowse:()=>void;
};

const demos:{label:string;email:string;icon:IconName}[] = [
  {label:'Customer',email:'customer@queueless.demo',icon:'person-outline'},
  {label:'Staff',email:'staff@queueless.demo',icon:'briefcase-outline'},
  {label:'Kitchen',email:'kitchen@queueless.demo',icon:'restaurant-outline'},
  {label:'Manager',email:'manager@queueless.demo',icon:'settings-outline'},
];

export default function LoginScreen({email,password,busy,setEmail,setPassword,onLogin,onRegister,onBrowse}:Props) {
  const [isRegistering, setRegistering] = useState(false);
  const [name, setName] = useState('');
  return <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':'height'}>
    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{padding:24,paddingVertical:30,gap:24,flexGrow:1,justifyContent:'center'}}>
      <View style={{alignItems:'center'}}><Logo/></View>
      <View style={{alignItems:'center',gap:10}}>
        <Text style={s.h1}>Welcome to QueueLess</Text>
        <Text style={[s.body,{textAlign:'center'}]}>Join restaurant queues and pre-order food.</Text>
      </View>
      <Card style={{gap:19,padding:22}}>
        <Text style={s.h2}>{isRegistering ? 'Create a customer account' : 'Sign in'}</Text>
        {isRegistering && <Field label="Your name" value={name} onChangeText={setName}/>}
        <Field label="Email address" value={email} onChangeText={setEmail} placeholder="you@example.com"/>
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="Enter your password"/>
        {isRegistering && <Text style={s.muted}>Use at least 12 characters for your password.</Text>}
        <Button title={isRegistering ? 'Create account' : 'Sign in'} onPress={isRegistering ? () => onRegister(name) : onLogin} disabled={busy||!email.trim()||!password||(isRegistering&&!name.trim())}/>
        <Button title={isRegistering ? 'Use an existing account' : 'Create a customer account'} outline onPress={() => setRegistering(value => !value)} disabled={busy}/>
        <Button title="Browse restaurants" outline onPress={onBrowse} disabled={busy}/>
      </Card>
      {!isRegistering && <View style={{gap:12}}>
        <Text style={[s.label,{textAlign:'center'}]}>Try a demo account</Text>
        <View style={[s.row,{alignItems:'stretch'}]}>
          {demos.map(d=><Pressable key={d.email} accessibilityRole="button" accessibilityLabel={`Use ${d.label.toLowerCase()} demo account`} accessibilityState={{selected:email===d.email,disabled:busy}} disabled={busy} onPress={()=>{setEmail(d.email);setPassword('QueueLess123!');}} style={{flex:1,alignItems:'center',gap:7,paddingVertical:13,borderRadius:16,borderWidth:1,borderColor:email===d.email?colors.primary:colors.line,backgroundColor:email===d.email?colors.soft:colors.surface}}>
            <Icon name={d.icon} size={23}/><Text style={[s.label,{fontSize:13,color:colors.primary}]}>{d.label}</Text>
          </Pressable>)}
        </View>
        <Text selectable style={[s.muted,{textAlign:'center',fontSize:12}]}>Demo password: QueueLess123!</Text>
      </View>}
    </ScrollView>
  </KeyboardAvoidingView>;
}
