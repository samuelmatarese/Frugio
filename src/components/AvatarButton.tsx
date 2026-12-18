// Menu button in the top right corner of Home (redesign: three lines instead of the initials), opens the menu.

import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors } from '@/theme';

import { Icon } from './Icon';

export function AvatarButton() {
  const { user } = useApp();
  if (!user) return null;
  return (
    <Pressable
      onPress={() => router.push('/menu')}
      style={styles.button}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={de.home.openMenu}
    >
      <Icon name="menu" size={22} color={colors.inkMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
