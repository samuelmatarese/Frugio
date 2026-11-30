// Voice capture lives in the «Sprechen» tab (Figma «07 · Sprechen»); this route forwards there.
import { Redirect } from 'expo-router';

export default function VoiceRedirect() {
  return <Redirect href="/voice" />;
}
