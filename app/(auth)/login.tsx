// Login and sign-up with e-mail and password (Nr. 15).

import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Field, Input, Notice, Screen } from '@/components/ui';
import { AuthError, BACKEND_KIND } from '@/data';
import { DEMO_EMAIL, DEMO_PASSWORD } from '@/data/mock';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

export default function LoginScreen() {
  const { signIn, signUp } = useApp();
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      if (mode === 'signIn') await signIn(email, password);
      else await signUp({ name, email, password });
    } catch (e) {
      setError(de.auth.errors[e instanceof AuthError ? e.code : 'unavailable']);
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <View style={styles.logo}>
              <MaterialCommunityIcons name="fridge-outline" size={40} color={colors.onBasil} />
            </View>
            <Text style={[typography.display, { color: colors.ink }]}>{de.appName}</Text>
            <Text style={[typography.body, { color: colors.inkMuted }]}>{de.tagline}</Text>
          </View>

          {mode === 'signUp' && (
            <Field label={de.auth.name}>
              <Input value={name} onChangeText={setName} autoComplete="given-name" textContentType="givenName" />
            </Field>
          )}
          <Field label={de.auth.email}>
            <Input
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
            />
          </Field>
          <Field label={de.auth.password}>
            <Input
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
              textContentType={mode === 'signIn' ? 'password' : 'newPassword'}
              onSubmitEditing={submit}
            />
          </Field>

          {error && <Notice text={error} tone="tomato" icon="alert-circle" />}

          <Button label={mode === 'signIn' ? de.auth.signIn : de.auth.signUp} onPress={submit} loading={busy} />

          <View style={styles.switchRow}>
            <Text style={[typography.bodySmall, { color: colors.inkMuted }]}>
              {mode === 'signIn' ? de.auth.noAccount : de.auth.hasAccount}
            </Text>
            <Pressable
              onPress={() => {
                setError(null);
                setMode(mode === 'signIn' ? 'signUp' : 'signIn');
              }}
              accessibilityRole="button"
              hitSlop={8}
            >
              <Text style={[typography.label, { color: colors.basil }]}>
                {mode === 'signIn' ? de.auth.signUp : de.auth.signIn}
              </Text>
            </Pressable>
          </View>

          {BACKEND_KIND === 'mock' && (
            <Text style={[typography.caption, styles.demo]}>{de.auth.demoHint(DEMO_EMAIL, DEMO_PASSWORD)}</Text>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space[6], gap: space[4], flexGrow: 1, justifyContent: 'center' },
  brand: { alignItems: 'center', gap: space[2], marginBottom: space[6] },
  logo: {
    width: 72,
    height: 72,
    borderRadius: radius.lg + 4,
    backgroundColor: colors.basil,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRow: { flexDirection: 'row', justifyContent: 'center', gap: space[1] },
  demo: { textAlign: 'center', color: colors.inkMuted, marginTop: space[4] },
});
