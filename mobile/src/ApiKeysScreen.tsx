import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { request } from './api';
import { ApiKey } from './types';
import { Button, Card, Field, Heading, s } from './ui';

export default function ApiKeysScreen({ restaurantId, token }: { restaurantId: string; token: string }) {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [name, setName] = useState('');
  const [secret, setSecret] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const path = `/restaurants/${restaurantId}/api-keys`;
  useEffect(() => {
    let active = true;
    request<ApiKey[]>(path, { token }).then(
      result => { if (active) setKeys(result); },
      error => { if (active) setError(error.message); },
    );
    return () => { active = false; };
  }, [path, token]);

  async function perform(action: () => Promise<void>) {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <View style={{ gap: 16 }}>
    <Heading title="Restaurant API keys" subtitle="Grant an integration read access to this restaurant’s available menu and queue estimates. Keys expire after 30 days."/>
    {error !== '' && <Text accessibilityRole="alert" style={s.body}>{error}</Text>}
    <Card style={{ gap: 12 }}>
      <Field label="Key name" value={name} onChangeText={setName} placeholder="Website menu display"/>
      <Button title="Create key" disabled={busy || !name.trim()} onPress={() => perform(async () => {
        const { secret, ...key } = await request<ApiKey & { secret: string }>(path, { method: 'POST', token, body: { name } });
        setKeys(previous => [...previous, key]);
        setSecret(secret);
        setName('');
      })}/>
      {secret !== '' && <View style={{ gap: 8 }}>
        <Text style={s.h3}>Copy this key now</Text>
        <Text selectable style={s.body}>{secret}</Text>
        <Button outline small title="Hide key" onPress={() => setSecret('')}/>
      </View>}
    </Card>
    {keys.map(key => <Card key={key.id} style={{ gap: 8 }}>
      <Text style={s.h3}>{key.name}</Text>
      <Text style={s.muted}>{key.revokedAt ? 'Revoked' : Date.parse(key.expiresAt) <= Date.now() ? 'Expired' : `Expires ${new Date(key.expiresAt).toLocaleDateString()}`}</Text>
      {!key.revokedAt && Date.parse(key.expiresAt) > Date.now() && <Button outline small title="Revoke key" disabled={busy} onPress={() => perform(async () => {
        const revoked = await request<ApiKey>(`${path}/${key.id}`, { method: 'DELETE', token });
        setKeys(previous => previous.map(current => current.id === revoked.id ? revoked : current));
        setSecret('');
      })}/>}
    </Card>)}
  </View>;
}
