import { createElement } from 'react';

export type MapProps = { url: string; title: string };

export default function RestaurantMap({ url, title }: MapProps) {
  return createElement('iframe', {
    src: url,
    title,
    loading: 'lazy',
    referrerPolicy: 'strict-origin-when-cross-origin',
    style: { width: '100%', height: '100%', border: 0, display: 'block' },
  });
}
