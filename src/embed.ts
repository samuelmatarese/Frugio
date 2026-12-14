import { Platform } from 'react-native';

// True when the web build runs inside the presentation (showcase/) with `?embed=1`.
// Read once at start-up: the query string disappears as soon as the router changes the URL.
export const EMBEDDED =
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  window.parent !== window &&
  /[?&]embed=1\b/.test(window.location.search);

// ---- spoken input in the presentation (showcase/mirror.js)
// The presentation and its speaker notes each run a copy of the app and replay every tap in the other copy. The
// microphone can only serve one of them, so only the copy that was really tapped listens; it sends what it hears,
// and the other copy shows the same and evaluates the same sentence.

/** What the listening copy reports: its state, the live transcript, a problem and, once it stopped, the final text. */
export interface SpeechMirror {
  state: 'idle' | 'listening' | 'transcribing';
  transcript: string;
  problem: string | null;
  /** Set once listening ended: the text to evaluate ('' when nothing was understood). */
  final: string | null;
}

// Replayed taps are synthetic events (isTrusted false); the last pointer press tells which kind a press was.
let lastPressReal = true;
if (EMBEDDED) {
  window.addEventListener('pointerdown', (e) => (lastPressReal = e.isTrusted), true);
  window.addEventListener('keydown', (e) => (lastPressReal = e.isTrusted), true);
}
/** True when the press being handled was replayed from the other copy. */
export const pressIsMirrored = () => EMBEDDED && !lastPressReal;

export function sendSpeech(m: SpeechMirror) {
  if (EMBEDDED) window.parent.postMessage({ type: 'frugio:speech', ...m }, window.location.origin);
}

const speechListeners = new Set<(m: SpeechMirror) => void>();
if (EMBEDDED) {
  window.addEventListener('message', (e) => {
    const d = e.data as ({ type?: unknown } & Partial<SpeechMirror>) | null;
    if (e.origin !== window.location.origin || !d || d.type !== 'frugio:speech-in') return;
    const m: SpeechMirror = {
      state: d.state === 'listening' || d.state === 'transcribing' ? d.state : 'idle',
      transcript: typeof d.transcript === 'string' ? d.transcript : '',
      problem: typeof d.problem === 'string' ? d.problem : null,
      final: typeof d.final === 'string' ? d.final : null,
    };
    speechListeners.forEach((fn) => fn(m));
  });
}
/** Listens to the other copy's spoken input; returns the unsubscribe function. */
export function onMirroredSpeech(fn: (m: SpeechMirror) => void) {
  speechListeners.add(fn);
  return () => {
    speechListeners.delete(fn);
  };
}
