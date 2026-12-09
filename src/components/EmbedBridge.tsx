// Lets the presentation (showcase/) show this app live on its 3D phone. The presentation loads the web
// build in an iframe with `?embed=1`; then, and only then, this bridge
// - signs in with the demo account (mock backend only), so the app opens on Home instead of the login,
// - switches screens when the presentation asks (one screen per step of its prototype chapter),
// - passes the presentation's keys back up (arrows, «I»), so they keep working after a tap in the app.
// Messages are only accepted from the same origin (the presentation and the app share the GitHub Pages site).
// Embedded, the mock data lives in memory only (see data/storage.ts): the presentation and its speaker notes each
// run a copy of the app and mirror every tap into the other, so both must start from the same fresh demo data.
import { router } from 'expo-router';
import { useEffect } from 'react';

import { BACKEND_KIND } from '@/data';
import { DEMO_EMAIL, DEMO_PASSWORD } from '@/data/mock';
import { EMBEDDED } from '@/embed';
import { useApp } from '@/state/AppProvider';

// arrow keys step through the slides, «I» switches the presentation's operating mode on and off
const NAV_KEYS = ['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'i', 'I'];

export function EmbedBridge() {
  const { user, signIn } = useApp();

  const signedIn = Boolean(user);
  useEffect(() => {
    if (EMBEDDED && user === null && BACKEND_KIND === 'mock') signIn(DEMO_EMAIL, DEMO_PASSWORD).catch(() => undefined);
  }, [user, signIn]);

  // «ready» only once someone is signed in, so the presentation never shows the login screen;
  // repeated whenever the presentation asks (it may have missed the first one)
  useEffect(() => {
    if (!EMBEDDED || !signedIn) return undefined;
    const origin = window.location.origin;
    const ready = () => window.parent.postMessage({ type: 'frugio:ready' }, origin);
    const onHello = (e: MessageEvent) => {
      if (e.origin === origin && (e.data as { type?: unknown } | null)?.type === 'frugio:hello') ready();
    };
    ready();
    window.addEventListener('message', onHello);
    return () => window.removeEventListener('message', onHello);
  }, [signedIn]);

  useEffect(() => {
    if (!EMBEDDED) return undefined;
    const origin = window.location.origin;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== origin) return;
      const d = e.data as { type?: unknown; path?: unknown } | null;
      if (!d || d.type !== 'frugio:navigate' || typeof d.path !== 'string' || !d.path.startsWith('/')) return;
      // close a capture modal first, then go to the screen
      if (router.canDismiss()) router.dismissAll();
      router.navigate(d.path as never);
    };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      if (NAV_KEYS.includes(e.key)) window.parent.postMessage({ type: 'frugio:key', key: e.key }, origin);
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return null;
}
