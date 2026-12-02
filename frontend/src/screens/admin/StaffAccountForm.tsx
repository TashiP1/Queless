import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { isValidPassword, passwordRequirement } from '../../../../shared/passwordPolicy';
import { Button, colors, Field, Icon, s } from '../../components/ui';
import type { Restaurant } from '../../types';
import { StaffRole, staffRoles } from './staffAccounts';

export type NewStaffAccount = {
  name: string;
  email: string;
  password: string;
  role: StaffRole;
  restaurantId: string;
};

export function Choice({ label, selected, onPress }: {label:string; selected:boolean; onPress:()=>void}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.choice, selected && styles.selected]}
    >
      <Text style={[s.label, selected && styles.selectedText]}>{label}</Text>
    </Pressable>
  );
}

export function StaffAccountForm({ restaurants, busy, onSubmit }: {
  restaurants: Restaurant[];
  busy: boolean;
  onSubmit: (account: NewStaffAccount) => void;
}) {
  const [selectedRestaurant, setSelectedRestaurant] = useState('');
  const restaurantId = restaurants.find(restaurant => restaurant.id === selectedRestaurant)?.id ?? restaurants[0]?.id ?? '';
  const [role, setRole] = useState<StaffRole>('staff');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const canSubmit = name.trim() && email.trim() && isValidPassword(password) && restaurantId;

  return (
    <View style={styles.form}>
      <Field label="Full name" value={name} onChangeText={setName} placeholder="Staff member’s name"/>
      <Field label="Email address" value={email} onChangeText={setEmail} placeholder="name@example.com"/>
      <View style={{ gap: 7 }}>
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry={!showPassword}/>
        <View style={styles.passwordHelp}>
          <Text style={[s.muted, { flex: 1 }]}>{passwordRequirement}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            onPress={() => setShowPassword(previous => !previous)} style={styles.showPassword}>
            <Icon name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18}/>
            <Text style={[s.label, styles.selectedText]}>{showPassword ? 'Hide' : 'Show'}</Text>
          </Pressable>
        </View>
      </View>
      <View style={{ gap: 7 }}>
        <Text style={s.label}>Restaurant</Text>
        <View style={styles.choices}>
          {restaurants.map(restaurant => <Choice key={restaurant.id} label={restaurant.name}
            selected={restaurantId === restaurant.id} onPress={() => setSelectedRestaurant(restaurant.id)}/>)}
        </View>
      </View>
      <View style={{ gap: 7 }}>
        <Text style={s.label}>Role</Text>
        <View style={styles.choices}>
          {(Object.keys(staffRoles) as StaffRole[]).map(option => <Choice key={option}
            label={staffRoles[option]} selected={role === option} onPress={() => setRole(option)}/>)}
        </View>
      </View>
      <Button title={busy ? 'Creating…' : 'Create staff account'} icon="person-add-outline"
        disabled={busy || !canSubmit} onPress={() => onSubmit({ name, email, password, role, restaurantId })}/>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 17 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 13 },
  selected: { backgroundColor: colors.soft, borderColor: colors.primary },
  selectedText: { color: colors.primary },
  passwordHelp: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  showPassword: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 5 },
});
