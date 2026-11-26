import type { TextStyle } from 'react-native';

// Design tokens from the Figma file «UCD-Prototype» (variables collection).
// Names follow the Figma variables so design and code can be compared 1:1.

export const colors = {
  ink: '#1c2621',
  inkMuted: '#5a6560',
  surface: '#faf8f3',
  surfaceRaised: '#ffffff',
  border: '#e2ded3',
  basil: '#2e6b46',
  basilSoft: '#e2efe6',
  onBasil: '#ffffff',
  amber: '#9c5500',
  amberSoft: '#fcefd9',
  tomato: '#b3261e',
  tomatoSoft: '#fbe5e2',
} as const;

export const space = {
  1: 4,
  2: 8,
  4: 16,
  6: 24,
} as const;

export const radius = {
  sm: 8,
  lg: 16,
  pill: 999,
} as const;

// ASSUMPTION: Figma uses the font «Figtree». Loading it needs an extra package
// (e.g. @expo-google-fonts/figtree), which has to be recorded under «Entscheide»
// first. Until then the system font is used; sizes, weights and line heights match Figma.
export const typography = {
  display: { fontSize: 28, fontWeight: '700', lineHeight: 34 },
  title: { fontSize: 20, fontWeight: '600', lineHeight: 26 },
  bodyStrong: { fontSize: 16, fontWeight: '600', lineHeight: 24 },
  body: { fontSize: 16, fontWeight: '400', lineHeight: 24 },
  bodySmall: { fontSize: 14, fontWeight: '400', lineHeight: 20 },
  label: { fontSize: 14, fontWeight: '600', lineHeight: 20 },
  caption: { fontSize: 12, fontWeight: '500', lineHeight: 16 },
} as const satisfies Record<string, TextStyle>;

export const theme = { colors, space, radius, typography } as const;
