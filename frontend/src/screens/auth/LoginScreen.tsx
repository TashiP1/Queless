import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Button, colors, Field, Icon, s } from '../../components/ui';
import { isValidPassword, passwordRequirement } from '../../../../shared/passwordPolicy';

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

export default function LoginScreen({email,password,busy,setEmail,setPassword,onLogin,onRegister,onBrowse}:Props) {
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  const [isRegistering, setRegistering] = useState(false);
  const [name, setName] = useState('');
  const canSubmit = email.trim() && (isRegistering ? name.trim() && isValidPassword(password) : password);
  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS==='ios'?'padding':'height'}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <View pointerEvents="none" style={[styles.wave, wide && styles.wideWave]}>
        <LinearGradient colors={['#ECD77E', '#79B38E', '#157B6F', colors.primary]}
          start={{x:0,y:0}} end={{x:1,y:0.4}} style={StyleSheet.absoluteFill}/>
      </View>
      <View style={[styles.page, wide && styles.widePage]}>
        <View style={[styles.header, wide && styles.wideHeader]}>
          <View pointerEvents="none" accessible={false} accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants" style={styles.illustration}>
            <LinearGradient colors={['#AAD292', '#308D72', colors.primary]}
              start={{x:0,y:0}} end={{x:1,y:1}} style={styles.ticket}>
              <Icon name="ticket-outline" color={colors.surface} size={32}/>
            </LinearGradient>
            <View style={styles.clock}>
              <Icon name="time-outline" color={colors.primary} size={19}/>
            </View>
          </View>
          <Text accessibilityRole="header" style={[styles.title, wide && styles.wideTitle]}>Welcome to QueueLess</Text>
          <Text style={s.body}>Join restaurant queues and pre-order food.</Text>
        </View>
        <View style={[styles.form, wide && styles.wideForm]}>
          {isRegistering ? (
            <View style={s.row}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back to sign in" disabled={busy}
                style={styles.backButton} onPress={() => setRegistering(false)}>
                <Icon name="chevron-back"/>
              </Pressable>
              <Text style={[s.h2, {flexShrink:1}]}>Create a customer account</Text>
            </View>
          ) : <Text style={s.h2}>Sign in</Text>}
          {isRegistering && <Field label="Your name" value={name} onChangeText={setName}/>}
          <Field label="Email address" value={email} onChangeText={setEmail} placeholder="you@example.com"/>
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="Enter your password"/>
          {isRegistering && <Text style={s.muted}>{passwordRequirement}</Text>}
          <Button title={isRegistering ? 'Create account' : 'Sign in'}
            onPress={isRegistering ? () => onRegister(name) : onLogin} disabled={busy||!canSubmit}/>
          {!isRegistering && <Button title="Create a customer account" outline onPress={() => setRegistering(true)} disabled={busy}/>}
          <Button title="Browse restaurants" outline onPress={onBrowse} disabled={busy}/>
        </View>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  content: { flexGrow: 1, alignItems: 'center' },
  page: {
    width: '100%', maxWidth: 500, paddingHorizontal: 24,
    paddingTop: 38, paddingBottom: 32, gap: 30,
  },
  widePage: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    maxWidth: 1000, paddingHorizontal: 48, paddingTop: 198, paddingBottom: 52, gap: 72,
  },
  header: { gap: 8 },
  wideHeader: { flex: 1 },
  wave: {
    position: 'absolute', top: 0, right: 0, width: '80%', height: 128,
    borderBottomLeftRadius: 190, overflow: 'hidden',
  },
  wideWave: { width: '65%', height: 175, borderBottomLeftRadius: 240 },
  illustration: { width: 79, height: 70, marginBottom: 13 },
  ticket: {
    width: 64, height: 61, marginLeft: 3, marginTop: 3, borderRadius: 19,
    borderWidth: 2, borderColor: '#EDF6E7',
    alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-9deg' }],
  },
  clock: {
    position: 'absolute', right: 0, bottom: 0, width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line,
    alignItems: 'center', justifyContent: 'center',
  },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.75, color: colors.ink },
  wideTitle: { fontSize: 42, letterSpacing: -1.4 },
  form: { gap: 15 },
  wideForm: { flex: 1, maxWidth: 420 },
  backButton: {
    minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.soft, borderRadius: 12,
  },
});
