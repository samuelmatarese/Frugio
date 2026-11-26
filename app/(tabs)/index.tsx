import { ScrollView, StyleSheet, Text } from 'react-native';

import { AiStatusBanner } from '@/components/AiStatusBanner';
import { de } from '@/strings/de';
import { colors, space, typography } from '@/theme';

export default function HomeScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <AiStatusBanner />
      <Text style={styles.heading}>{de.home.title}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.surface },
  container: { padding: space[4], gap: space[4] },
  heading: { ...typography.title, color: colors.ink },
});
