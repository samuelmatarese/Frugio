// Figma icon set (Design System page, frame «Icons»): line icons, 24 px, 2 px stroke.
// Rendered with expo-image and tinted with the given colour.

import type { StyleProp, ImageStyle } from 'react-native';

import { colors } from '@/theme';
import { TintedImage } from './TintedImage';

export const ICON_SOURCES = {
  home: require('../../assets/icons/home.svg'),
  fridge: require('../../assets/icons/fridge.svg'),
  camera: require('../../assets/icons/camera.svg'),
  pen: require('../../assets/icons/pen.svg'),
  book: require('../../assets/icons/book.svg'),
  mic: require('../../assets/icons/mic.svg'),
  search: require('../../assets/icons/search.svg'),
  back: require('../../assets/icons/back.svg'),
  chev: require('../../assets/icons/chev.svg'),
  alert: require('../../assets/icons/alert.svg'),
  snow: require('../../assets/icons/snow.svg'),
  box: require('../../assets/icons/box.svg'),
  check: require('../../assets/icons/check.svg'),
  x: require('../../assets/icons/x.svg'),
  trash: require('../../assets/icons/trash.svg'),
  scan: require('../../assets/icons/scan.svg'),
  list: require('../../assets/icons/list.svg'),
  chart: require('../../assets/icons/chart.svg'),
  users: require('../../assets/icons/users.svg'),
  settings: require('../../assets/icons/settings.svg'),
  help: require('../../assets/icons/help.svg'),
  info: require('../../assets/icons/info.svg'),
  shield: require('../../assets/icons/shield.svg'),
  logout: require('../../assets/icons/logout.svg'),
  flash: require('../../assets/icons/flash.svg'),
  image: require('../../assets/icons/image.svg'),
  clock: require('../../assets/icons/clock.svg'),
  leaf: require('../../assets/icons/leaf.svg'),
  plus: require('../../assets/icons/plus.svg'),
  minus: require('../../assets/icons/minus.svg'),
  eye: require('../../assets/icons/eye.svg'),
  send: require('../../assets/icons/send.svg'),
  receipt: require('../../assets/icons/receipt.svg'),
  gift: require('../../assets/icons/gift.svg'),
  fork: require('../../assets/icons/fork.svg'),
  cal: require('../../assets/icons/cal.svg'),
  meat: require('../../assets/icons/meat.svg'),
  fish: require('../../assets/icons/fish.svg'),
  carrot: require('../../assets/icons/carrot.svg'),
  apple: require('../../assets/icons/apple.svg'),
  milk: require('../../assets/icons/milk.svg'),
  pot: require('../../assets/icons/pot.svg'),
  bottle: require('../../assets/icons/bottle.svg'),
  jar: require('../../assets/icons/jar.svg'),
  dots: require('../../assets/icons/dots.svg'),
  refresh: require('../../assets/icons/refresh.svg'),
  bowl: require('../../assets/icons/bowl.svg'),
  takeout: require('../../assets/icons/takeout.svg'),
  menu: require('../../assets/icons/menu.svg'),
} as const;

export type IconName = keyof typeof ICON_SOURCES;

export function Icon({
  name,
  size = 24,
  color = colors.ink,
  style,
  accessibilityLabel,
}: {
  name: IconName;
  size?: number;
  color?: string;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}) {
  return (
    <TintedImage
      source={ICON_SOURCES[name]}
      style={[{ width: size, height: size }, style]}
      tintColor={color}
      contentFit="contain"
      accessible={accessibilityLabel !== undefined}
      accessibilityLabel={accessibilityLabel}
    />
  );
}
