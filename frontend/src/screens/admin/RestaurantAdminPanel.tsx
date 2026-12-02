import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, colors, Field, Heading, s, Status } from '../../components/ui';
import { ApiError, reference, request } from '../../services/api';
import type { Restaurant } from '../../types';

type Props = {
  token: string;
  restaurants: Restaurant[];
  onAdded: (restaurant: Restaurant) => void;
  onSessionExpired: (token: string) => void;
};

const initial = {
  name: '', cuisine: '', city: '', address: '', latitude: '', longitude: '',
  open: '08:00', close: '22:00', timezone: 'Asia/Thimphu',
};

export default function RestaurantAdminPanel({ token, restaurants, onAdded, onSessionExpired }: Props) {
  const [adding, setAdding] = useState(false);
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requestId = useRef(reference());
  const change = (key: keyof typeof initial) => (value: string) => setValues(previous => ({...previous, [key]: value}));
  const latitude = Number(values.latitude);
  const longitude = Number(values.longitude);
  const valid = Object.values(values).every(value => value.trim()) &&
    Number.isFinite(latitude) && Math.abs(latitude) <= 85 &&
    Number.isFinite(longitude) && Math.abs(longitude) <= 180;

  async function save() {
    if (busy || !valid) return;
    setBusy(true);
    setError('');
    try {
      const restaurant = await request<Restaurant>('/admin/restaurants', {
        method: 'POST', token,
        body: { ...values, latitude, longitude, requestId: requestId.current },
      });
      onAdded(restaurant);
      setNotice(`${restaurant.name} was added. Assign it a manager under Staff access to set up the queue.`);
      setValues(initial);
      setAdding(false);
      requestId.current = reference();
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onSessionExpired(token);
      else setError(reason instanceof Error ? reason.message : 'Could not add the restaurant.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 15 }}>
      <View style={[s.between, { flexWrap: 'wrap' }]}>
        <Heading title="Restaurants"/>
        {!adding && <Button title="Add restaurant" icon="add-outline" small onPress={() => {
          setNotice('');
          setAdding(true);
        }}/>}
      </View>
      {notice !== '' && <Text accessibilityLiveRegion="polite" style={[s.body, { color: colors.primary }]}>{notice}</Text>}
      {adding && <Card style={{ gap: 14 }}>
        <Heading title="New restaurant"/>
        {error !== '' && <Text accessibilityRole="alert" style={[s.body, { color: '#983149' }]}>{error}</Text>}
        <Field label="Restaurant name" value={values.name} onChangeText={change('name')}/>
        <Field label="Cuisine" value={values.cuisine} onChangeText={change('cuisine')}/>
        <Field label="City" value={values.city} onChangeText={change('city')}/>
        <Field label="Street address" value={values.address} onChangeText={change('address')}/>
        <Text style={s.muted}>Enter the coordinates of the restaurant’s map pin in decimal degrees.</Text>
        <View style={s.row}>
          <View style={{ flex: 1 }}><Field label="Latitude" value={values.latitude} onChangeText={change('latitude')} placeholder="27.4747"/></View>
          <View style={{ flex: 1 }}><Field label="Longitude" value={values.longitude} onChangeText={change('longitude')} placeholder="89.6376"/></View>
        </View>
        <View style={s.row}>
          <View style={{ flex: 1 }}><Field label="Opens (HH:MM)" value={values.open} onChangeText={change('open')}/></View>
          <View style={{ flex: 1 }}><Field label="Closes (HH:MM)" value={values.close} onChangeText={change('close')}/></View>
        </View>
        <Field label="Time zone" value={values.timezone} onChangeText={change('timezone')}/>
        <View style={[s.row, { flexWrap: 'wrap' }]}>
          <Button title={busy ? 'Adding…' : 'Save restaurant'} disabled={busy || !valid} onPress={() => void save()}/>
          <Button title="Cancel" outline disabled={busy} onPress={() => {
            setAdding(false);
            setValues(initial);
            setError('');
            requestId.current = reference();
          }}/>
        </View>
      </Card>}
      {restaurants.map(restaurant => <Card key={restaurant.id} style={{ gap: 7 }}>
        <View style={[s.between, { flexWrap: 'wrap' }]}>
          <Text style={s.h3}>{restaurant.name}</Text>
          <Status value={restaurant.accepting ? 'Queue open' : 'Queue paused'}/>
        </View>
        <Text style={s.muted}>{restaurant.address ? `${restaurant.address} · ` : ''}{restaurant.city}</Text>
      </Card>)}
    </View>
  );
}
