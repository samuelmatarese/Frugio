// Initials in the top right corner (Figma «MB»), opens the menu.

import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, typography } from '@/theme';

export function AvatarButton() {
  const { user } = useApp();
  if (!user) return null;
  return (
    <Pressable
      onPress={() => router.push('/menu')}
      style={styles.avatar}
      accessibilityRole="button"
      accessibilityLabel={de.home.openMenu}
    >
      <Text style={[typography.label, { color: colors.basil }]}>{user.name.slice(0, 2).toUpperCase()}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.basilSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
