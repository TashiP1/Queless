import { useRef, useState, type ComponentRef } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import * as Location from 'expo-location';
import { BottomNav, TopBar } from '../../components/appViews';
import { Asset, Button, Card, colors, Empty, Heading, Icon, s } from '../../components/ui';
import type { Restaurant, Screen } from '../../types';
import RestaurantMap from './RestaurantMap';

type Point = { latitude: number; longitude: number };
type Props = {
  restaurants: Restaurant[];
  signedIn: boolean;
  go: (screen: Screen) => void;
  selectRestaurant: (restaurant: Restaurant) => void;
};

function pointOf({ latitude, longitude }: Restaurant): Point | null {
  return typeof latitude === 'number' && typeof longitude === 'number' ? { latitude, longitude } : null;
}

const radians = (angle: number) => angle * Math.PI / 180;

function distanceBetween(from: Point, to: Point) {
  const latDifference = radians(to.latitude - from.latitude);
  const lonDifference = radians(to.longitude - from.longitude);
  const a = Math.sin(latDifference / 2) ** 2 +
    Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(lonDifference / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

function mapLinks({ latitude, longitude }: Point) {
  const margin = 0.009;
  const bounds = [
    Math.max(-180, longitude - margin), Math.max(-85.05, latitude - margin),
    Math.min(180, longitude + margin), Math.min(85.05, latitude + margin),
  ];
  const marker = encodeURIComponent(`${latitude},${longitude}`);
  return {
    embed: `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bounds.join(','))}&layer=mapnik&marker=${marker}`,
    external: `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`,
  };
}

export default function RestaurantsScreen({ restaurants, signedIn, go, selectRestaurant }: Props) {
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [selection, setSelection] = useState('');
  const [location, setLocation] = useState<Point | null>(null);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState('');
  const rows = restaurants.map(restaurant => {
    const point = pointOf(restaurant);
    return { restaurant, point, distance: location && point ? distanceBetween(location, point) : null };
  });
  if (location) rows.sort((left, right) => (left.distance ?? Infinity) - (right.distance ?? Infinity));
  const mapped = rows.find(row => row.point && row.restaurant.id === selection) ?? rows.find(row => row.point);
  const links = mapped?.point && mapLinks(mapped.point);

  async function locate() {
    setLocating(true);
    setMessage('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setMessage('Allow location access to sort restaurants by distance.');
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setLocation({ latitude: coords.latitude, longitude: coords.longitude });
      setSelection('');
    } catch {
      setMessage('Your current location is unavailable. You can still browse all restaurants.');
    } finally {
      setLocating(false);
    }
  }

  return <>
    <TopBar title="Find Restaurants Near Me" onBack={() => go(signedIn ? 'scan' : 'login')}/>
    <ScrollView ref={scroll} contentContainerStyle={styles.content}>
      <View style={[s.between, styles.header]}>
        <Heading title="Nearby restaurants"/>
        <Button title={locating ? 'Getting location…' : 'Use my location'} icon="locate-outline"
          outline small disabled={locating} onPress={locate}/>
      </View>
      {!!message && <Text accessibilityLiveRegion="polite" style={s.muted}>{message}</Text>}
      <View style={[styles.layout, wide && styles.columns]}>
        {mapped && links && <Card style={styles.column}>
          <Heading title="Map" subtitle={mapped.restaurant.name}/>
          <View style={[styles.map, wide && styles.wideMap]}>
            <RestaurantMap key={mapped.restaurant.id} url={links.embed} title={`Map showing ${mapped.restaurant.name}`}/>
          </View>
          <Button title="Open in OpenStreetMap" small outline icon="open-outline" onPress={() => {
            void Linking.openURL(links.external).catch(() => setMessage('Could not open the map in your browser.'));
          }}/>
        </Card>}
        <View style={styles.column}>
          {rows.map(({ restaurant, point, distance }) => (
            <Card key={restaurant.id} style={styles.item}>
              <Pressable accessibilityRole="button" accessibilityLabel={`View ${restaurant.name}`}
                onPress={() => selectRestaurant(restaurant)} style={s.row}>
                <Asset name={restaurant.image} style={styles.photo}/>
                <View style={styles.details}>
                  <Text style={s.h3}>{restaurant.name}</Text>
                  <Text style={s.muted}>{restaurant.cuisine} · {restaurant.city}</Text>
                  {!!restaurant.address && <Text style={s.muted}>{restaurant.address}</Text>}
                  {distance !== null && <Text style={s.muted}>{distance.toFixed(1)} km away</Text>}
                </View>
                <Icon name="chevron-forward" size={18}/>
              </Pressable>
              {point && <Button title={mapped?.restaurant.id === restaurant.id ? 'Showing on map' : 'Show on map'}
                icon="location-outline" small outline onPress={() => {
                  setSelection(restaurant.id);
                  if (!wide) scroll.current?.scrollTo({ y: 0, animated: true });
                }}/>}
            </Card>
          ))}
          {!rows.length && <Empty icon="restaurant-outline" title="No restaurants yet" body="Restaurants will appear here when they are added."/>}
        </View>
      </View>
    </ScrollView>
    {signedIn && <BottomNav screen="restaurants" go={go}/>}
  </>;
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  header: { flexWrap: 'wrap', gap: 12 },
  layout: { gap: 14 },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { flex: 1, gap: 12, minWidth: 0 },
  item: { gap: 12 },
  details: { flex: 1, gap: 4 },
  photo: { width: 64, height: 64, borderRadius: 10 },
  map: { height: 225, backgroundColor: colors.soft, overflow: 'hidden', borderRadius: 12 },
  wideMap: { height: 310 },
});
