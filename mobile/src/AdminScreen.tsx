import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { request } from './api';
import { Restaurant } from './types';
import { Button, Card, Field, Heading, s } from './ui';

const roles = { staff: 'Front of house', kitchen: 'Kitchen', manager: 'Manager' };
type Role = keyof typeof roles;
type Staff = { id: string; name: string; email: string; role: Role; restaurantId: string; active: boolean };

export default function AdminScreen({ token, restaurants, onLogout }: {
  token: string; restaurants: Restaurant[]; onLogout: () => void;
}) {
  const [accounts, setAccounts] = useState<Staff[]>([]);
  const [restaurantId, setRestaurantId] = useState(restaurants[0]?.id ?? '');
  const [role, setRole] = useState<Role>('staff');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    request<Staff[]>('/admin/staff', { token }).then(
      staff => { if (active) setAccounts(staff); },
      error => { if (active) setError(error.message); },
    );
    return () => { active = false; };
  }, [token]);

  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
    <View style={s.between}><Heading title="Staff access"/><Button outline small title="Sign out" onPress={onLogout}/></View>
    {error !== '' && <Text accessibilityRole="alert" style={s.body}>{error}</Text>}
    <Card style={{ gap: 12 }}>
      <Text style={s.h2}>Create a staff account</Text>
      <Field label="Name" value={name} onChangeText={setName}/>
      <Field label="Email" value={email} onChangeText={setEmail}/>
      <Field label="Password (12 or more characters)" value={password} onChangeText={setPassword} secureTextEntry/>
      <Text style={s.label}>Restaurant</Text>
      <View style={[s.row, { flexWrap: 'wrap' }]}>{restaurants.map(restaurant => <Button key={restaurant.id} small
        outline={restaurant.id !== restaurantId} title={restaurant.name} onPress={() => setRestaurantId(restaurant.id)}/>)}</View>
      <Text style={s.label}>Role</Text>
      <View style={[s.row, { flexWrap: 'wrap' }]}>{(Object.keys(roles) as Role[]).map(item => <Button key={item} small
        outline={role !== item} title={roles[item]} onPress={() => setRole(item)}/>)}</View>
      <Button title="Create staff account" disabled={busy || !name.trim() || !email.trim() || password.length < 12 || !restaurantId}
        onPress={() => perform(async () => {
          const account = await request<Staff>('/admin/staff', { method: 'POST', token, body: { name, email, password, restaurantId, role } });
          setAccounts(previous => [...previous, account]);
          setName('');
          setEmail('');
          setPassword('');
        })}/>
    </Card>
    {accounts.map(account => <Card key={account.id} style={{ gap: 8 }}>
      <Text style={s.h3}>{account.name}</Text>
      <Text style={s.body}>{account.email}</Text>
      <Text style={s.muted}>{roles[account.role]} · {restaurants.find(restaurant => restaurant.id === account.restaurantId)?.name} · {account.active ? 'Active' : 'Disabled'}</Text>
      <Button outline small title={account.active ? 'Disable account' : 'Enable account'} disabled={busy}
        onPress={() => perform(async () => {
          const updated = await request<Staff>(`/admin/staff/${account.id}`, { method: 'PATCH', token, body: { active: !account.active } });
          setAccounts(previous => previous.map(current => current.id === updated.id ? updated : current));
        })}/>
    </Card>)}
  </ScrollView>;
}
