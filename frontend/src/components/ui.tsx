import type { ComponentProps, ReactNode } from 'react';
import { Image, ImageSourcePropType, Pressable, StyleSheet, Text, TextInput, View, ViewStyle } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import catalog from '../../../shared/catalog.json';

const bundled:Record<string,ImageSourcePropType>={
  'assets/restaurant.png':require('../../assets/restaurant.png'),
  'assets/burger.png':require('../../assets/burger.png'),
  'assets/fries.png':require('../../assets/fries.png'),
  'assets/latte.png':require('../../assets/latte.png')
};
export const colors = {
  primary: '#185F4D',
  ink: '#152A23',
  body: '#2B463D',
  muted: '#526B63',
  placeholder: '#677D74',
  line: '#D4E3DC',
  soft: '#E6F2EC',
  surface: '#FFFFFF',
  background: '#F5F9F6',
  success: '#237954',
  camera: '#102A22',
};
export type IconName=ComponentProps<typeof Ionicons>['name'];
export function Icon({name,size=24,color=colors.primary}:{name:IconName;size?:number;color?:string}){return name==='restaurant'||name==='restaurant-outline'?<MaterialCommunityIcons name="silverware-fork-knife" size={size} color={color}/>:<Ionicons name={name} size={size} color={color}/>;}
export function Asset({name,style}:{name:string;style?:any}) {
  if (!name) return <View style={[{width:'100%',height:'100%',backgroundColor:colors.soft,alignItems:'center',justifyContent:'center'},style]}>
    <Icon name="restaurant-outline"/>
  </View>;
  const path=(catalog.assets as Record<string,string>)[name]??name;
  return <Image source={bundled[path]??{uri:path}} style={[{width:'100%',height:'100%'},style]} resizeMode="cover"/>;
}
export function Logo() {
  return <View style={s.row}>
    <View style={s.logo}><Text style={s.logoQ}>Q</Text></View>
    <Text style={s.brand}>QueueLess</Text>
  </View>;
}
export function Card({children,style}:{children:ReactNode;style?:ViewStyle}){return <View style={[s.card,style]}>{children}</View>;}
export function Button({title,onPress,icon,outline=false,disabled=false,small=false}:{title:string;onPress:()=>void;icon?:IconName;outline?:boolean;disabled?:boolean;small?:boolean}){
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[s.button, small&&s.smallButton, outline&&s.outline, {opacity:disabled?.45:pressed?.8:1}]}>
    <Text style={[s.buttonText, outline&&s.outlineText]}>{title}</Text>
    {icon&&<Icon name={icon} color={outline?colors.primary:colors.surface} size={20}/>}
  </Pressable>;
}
export function Field({label,value,onChangeText,placeholder,secureTextEntry=false,numeric=false}:{label:string;value:string;onChangeText:(v:string)=>void;placeholder?:string;secureTextEntry?:boolean;numeric?:boolean}){
  return <View style={{gap:8}}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.placeholder} secureTextEntry={secureTextEntry} keyboardType={numeric?'numeric':'default'} autoCapitalize="none" style={s.input}/></View>;
}
export function Heading({title,subtitle}:{title:string;subtitle?:string}){return <View style={{gap:7}}><Text style={s.h2}>{title}</Text>{subtitle&&<Text style={s.body}>{subtitle}</Text>}</View>;}
export function Empty({icon='leaf-outline',title,body}:{icon?:IconName;title:string;body:string}){return <View style={s.empty}><View style={s.iconCircle}><Icon name={icon} size={32}/></View><Text style={s.h2}>{title}</Text><Text style={[s.body,{textAlign:'center'}]}>{body}</Text></View>;}
export function Status({value}:{value:string}){return <View style={s.badge}><View style={[s.dot,{backgroundColor:value==='Ready'?colors.success:colors.primary}]}/><Text style={s.badgeText}>{value}</Text></View>;}
export const money=(n:number)=>`$${n.toFixed(2)}`;
export const s=StyleSheet.create({
  row:{flexDirection:'row',alignItems:'center',gap:10},between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
  card:{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line,borderRadius:20,padding:18,shadowColor:colors.ink,shadowOpacity:.045,shadowRadius:9,shadowOffset:{width:0,height:4},elevation:1},
  logo:{width:34,height:34,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:colors.primary},logoQ:{fontSize:23,fontWeight:'800',color:colors.surface},brand:{fontSize:23,fontWeight:'800',letterSpacing:-.8,color:colors.ink},
  button:{minHeight:50,borderRadius:10,backgroundColor:colors.primary,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,paddingHorizontal:15,paddingVertical:9},smallButton:{minHeight:44,paddingHorizontal:12},buttonText:{fontSize:16,fontWeight:'700',color:colors.surface,flexShrink:1},outline:{borderWidth:1,borderColor:colors.primary,backgroundColor:'transparent'},outlineText:{color:colors.primary},
  h1:{fontSize:27,fontWeight:'800',color:colors.ink,letterSpacing:-.8},h2:{fontSize:22,fontWeight:'700',color:colors.ink,letterSpacing:-.6},h3:{fontSize:17,fontWeight:'700',color:colors.ink},body:{fontSize:15.5,lineHeight:23,color:colors.body},muted:{fontSize:13,lineHeight:20,color:colors.muted},label:{fontSize:14,fontWeight:'600',color:colors.ink},input:{borderWidth:1,borderColor:colors.line,borderRadius:12,minHeight:50,paddingHorizontal:15,color:colors.ink,backgroundColor:colors.background,fontSize:16},
  iconCircle:{width:45,height:45,borderRadius:24,alignItems:'center',justifyContent:'center',backgroundColor:colors.soft},empty:{alignItems:'center',justifyContent:'center',paddingVertical:38,gap:15},badge:{flexDirection:'row',gap:6,alignItems:'center',backgroundColor:colors.soft,borderRadius:20,paddingVertical:6,paddingHorizontal:10},badgeText:{fontSize:12,fontWeight:'700',color:colors.primary},dot:{width:8,height:8,borderRadius:5},divider:{height:1,backgroundColor:colors.line,marginVertical:5}
});
