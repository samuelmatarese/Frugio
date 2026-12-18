// Web version of TintedImage: the icon is a CSS mask over a block of the colour.
// expo-image tints on the web with an SVG filter (filter: url(#…)); Safari draws nothing for it inside the
// presentation's 3D-transformed phone, so icons on the camera screen vanished there. A mask works everywhere.

import { Asset } from 'expo-asset';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import type { TintedImageProps } from './TintedImage';

export type { TintedImageProps } from './TintedImage';

export function TintedImage({
  source,
  tintColor,
  style,
  contentFit = 'contain',
  accessible,
  accessibilityLabel,
}: TintedImageProps) {
  const size = contentFit === 'fill' ? '100% 100%' : 'contain';
  const mask = `url("${Asset.fromModule(source).uri}") center / ${size} no-repeat`;
  return (
    <View
      style={style as StyleProp<ViewStyle>}
      accessible={accessible}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
    >
      <span
        aria-hidden
        style={{ position: 'absolute', inset: 0, backgroundColor: tintColor, WebkitMask: mask, mask }}
      />
    </View>
  );
}
