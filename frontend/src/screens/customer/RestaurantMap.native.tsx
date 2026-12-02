import { Text } from 'react-native';
import { WebView } from 'react-native-webview';
import { s } from '../../components/ui';
import type { MapProps } from './RestaurantMap';

export default function RestaurantMap({ url, title }: MapProps) {
  return (
    <WebView accessibilityLabel={title} source={{ uri: url }} startInLoadingState
      applicationNameForUserAgent="QueueLess" style={{ flex: 1 }}
      onShouldStartLoadWithRequest={request => request.url.startsWith('https://www.openstreetmap.org/export/embed.html?')}
      renderError={() => <Text style={[s.muted, { padding: 14 }]}>Map unavailable. Open it in your browser below.</Text>}/>
  );
}
