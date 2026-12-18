import type { TextStyle } from 'react-native';

// Design tokens of the painted redesign («Frugi malt», mockup frugio-redesign.html, Dec 2026).
// The token names stay those of the Figma file «UCD-Prototype» so the screens did not need renaming;
// only the values changed: a dark old-green night, cream text, cream for everything you tap,
// and the freshness colours only for freshness.

export const colors = {
  /** Text (cream). */
  ink: '#f3efe6',
  inkMuted: 'rgba(243, 239, 230, 0.64)',
  inkFaint: 'rgba(243, 239, 230, 0.4)',
  /** Screen background («night»). */
  surface: '#14201b',
  /** Cards and sheets. */
  surfaceRaised: '#1d2c25',
  /** Raised a little more (selected cards, pressed rows). */
  raised: '#22332b',
  /** Sunken wells: inputs, date boxes, steppers. */
  niche: '#101a16',
  deep: '#0b120f',
  /** Hairlines. */
  border: 'rgba(243, 239, 230, 0.1)',
  // «basil» was the green action colour. In the redesign everything you tap is cream; green is freshness only.
  basil: '#efe6d2',
  basilSoft: '#22332b',
  onBasil: '#2a1f16',
  /** Underlines of text links. */
  link: '#d6c9ad',
  linkLine: '#8a7457',
  amber: '#eaa53f',
  amberSoft: 'rgba(234, 165, 63, 0.14)',
  tomato: '#e0703f',
  tomatoSoft: 'rgba(224, 112, 63, 0.14)',
  // Fridge illustration
  fridgeHandle: 'rgba(243, 239, 230, 0.18)',
  fridgeLight: '#f5d18c',
  doorShelf: 'rgba(243, 239, 230, 0.12)',
} as const;

/** Freshness colours, fixed steps (style tile «Pegel»). Only for freshness, never for buttons. */
export const freshness = {
  today: '#e0703f',
  tomorrow: '#eaa53f',
  days2to3: '#d8c35a',
  fresh: '#7fd19b',
  track: '#efe6d2',
} as const;

/** Dark camera screens. */
export const darkColors = {
  surface: '#0c0d0b',
  surfaceRaised: '#1a1f1b',
  ink: '#f3efe6',
  inkMuted: 'rgba(243, 239, 230, 0.64)',
  scrim: 'rgba(12, 13, 11, 0.5)',
  frame: 'rgba(243, 239, 230, 0.4)',
} as const;

export const space = {
  1: 4,
  2: 8,
  4: 16,
  6: 24,
} as const;

export const radius = {
  sm: 9,
  lg: 16,
  pill: 999,
} as const;

// Schibsted Grotesk for everything you read as controls (titles, labels, names, numbers, buttons);
// EB Garamond only for Frugi's voice and the name Frugio (loaded in app/_layout.tsx).
// Android picks a custom font's weight only from the family name, so every weight has its own family
// and fontWeight is not set.
export const fonts = {
  regular: 'SchibstedGrotesk_400Regular',
  medium: 'SchibstedGrotesk_500Medium',
  semiBold: 'SchibstedGrotesk_600SemiBold',
  bold: 'SchibstedGrotesk_700Bold',
  voice: 'EBGaramond_500Medium',
  voiceItalic: 'EBGaramond_500Medium_Italic',
  quote: 'EBGaramond_400Regular_Italic',
} as const;

export const typography = {
  display: { fontFamily: fonts.semiBold, fontSize: 26, lineHeight: 32 },
  title: { fontFamily: fonts.semiBold, fontSize: 19, lineHeight: 25 },
  bodyStrong: { fontFamily: fonts.semiBold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  bodySmall: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: fonts.semiBold, fontSize: 15, lineHeight: 20 },
  caption: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 16 },
  /** Frugi's sentences (speech bubbles, the Home header). */
  voice: { fontFamily: fonts.voice, fontSize: 22, lineHeight: 26 },
  voiceSmall: { fontFamily: fonts.voice, fontSize: 17, lineHeight: 21 },
  /** The wordmark «Frugio». */
  wordmark: { fontFamily: fonts.voice, fontSize: 44, lineHeight: 50 },
} as const satisfies Record<string, TextStyle>;

export const theme = { colors, freshness, space, radius, fonts, typography } as const;
