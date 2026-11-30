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
  // Fridge illustration (Figma «Kühlschrank-Illustration», raw values, no variable in Figma)
  fridgeHandle: '#9ebfa8',
  fridgeLight: '#f5d18c',
  doorShelf: 'rgba(255, 255, 255, 0.4)',
} as const;

/** Dark camera screens (Figma variables «dunkel/…», «03 · Kamera»). */
export const darkColors = {
  surface: '#121613',
  surfaceRaised: '#1c211d',
  ink: '#ecf0eb',
  inkMuted: '#a3ada6',
  // Raw values from the Figma camera layers (no variable in Figma).
  scrim: 'rgba(18, 23, 18, 0.45)',
  frame: 'rgba(255, 255, 255, 0.35)',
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

// Figma uses the font «Figtree» (loaded in app/_layout.tsx).
// Android picks a custom font's weight only from the family name, so every
// weight has its own family and fontWeight is not set.
export const fonts = {
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semiBold: 'Figtree_600SemiBold',
  bold: 'Figtree_700Bold',
} as const;

export const typography = {
  display: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34 },
  title: { fontFamily: fonts.semiBold, fontSize: 20, lineHeight: 26 },
  bodyStrong: { fontFamily: fonts.semiBold, fontSize: 16, lineHeight: 24 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  bodySmall: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: fonts.semiBold, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
} as const satisfies Record<string, TextStyle>;

export const theme = { colors, space, radius, fonts, typography } as const;
