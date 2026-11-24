import { ScrollView, StyleSheet, Text } from 'react-native';

import { AiStatusBanner } from '@/components/AiStatusBanner';
import { de } from '@/strings/de';

export default function HomeScreen() {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <AiStatusBanner />
      <Text style={styles.heading}>{de.home.title}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  heading: { fontSize: 22, fontWeight: '700' },
});
