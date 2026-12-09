import { Platform } from 'react-native';

// True when the web build runs inside the presentation (showcase/) with `?embed=1`.
// Read once at start-up: the query string disappears as soon as the router changes the URL.
export const EMBEDDED =
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  window.parent !== window &&
  /[?&]embed=1\b/.test(window.location.search);
