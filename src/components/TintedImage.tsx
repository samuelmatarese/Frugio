// A one-colour image (line icon) in the given colour. On phones expo-image tints it natively;
// the web version (TintedImage.web.tsx) uses a CSS mask instead.

import { Image } from 'expo-image';
import type { ImageStyle, StyleProp } from 'react-native';

export type TintedImageProps = {
  source: number;
  tintColor: string;
  style?: StyleProp<ImageStyle>;
  /** fill: stretch to the box (brush strokes); contain (default): keep the aspect ratio (icons). */
  contentFit?: 'contain' | 'fill';
  accessible?: boolean;
  accessibilityLabel?: string;
};

export function TintedImage({
  source,
  tintColor,
  style,
  contentFit = 'contain',
  accessible,
  accessibilityLabel,
}: TintedImageProps) {
  return (
    <Image
      loading="eager"
      source={source}
      style={style}
      tintColor={tintColor}
      contentFit={contentFit}
      accessible={accessible}
      accessibilityLabel={accessibilityLabel}
    />
  );
}
