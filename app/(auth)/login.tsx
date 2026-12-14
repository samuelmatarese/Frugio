// Login and sign-up with e-mail and password (Nr. 15), Figma «01 · Login».
// «Mit Apple / Google anmelden» are shown as in Figma but do not contact Apple or Google:
// they sign in with the demo account (decision of the team, prototype only).

import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ICON_SOURCES } from '@/components/Icon';
import { Button, Field, Notice } from '@/components/ui';
import { AuthError, BACKEND_KIND } from '@/data';
import { DEMO_EMAIL, DEMO_PASSWORD } from '@/data/mock';
import { isHorseLogin } from '@/domain/horseGame';
import { useApp } from '@/state/AppProvider';
import { setStableOpen, useStableOpen } from '@/state/secretStable';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';
import { TintedImage } from '@/components/TintedImage';

const ASSETS = {
  background: require('../../assets/login/background.png'),
  appIcon: require('../../assets/login/app-icon.svg'),
  eye: ICON_SOURCES.eye,
  apple: require('../../assets/login/logo-apple.svg'),
  google: require('../../assets/login/logo-google.svg'),
};

export default function LoginScreen() {
  const { signIn, signUp } = useApp();
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'form' | 'apple' | 'google' | null>(null);
  const stableOpen = useStableOpen();

  // Easter egg: open the stable once its protected route is unlocked (not before, or the router
  // would refuse it).
  useEffect(() => {
    if (stableOpen) router.push('/stable');
  }, [stableOpen]);

  const run = async (kind: 'form' | 'apple' | 'google', action: () => Promise<void>) => {
    setError(null);
    setBusy(kind);
    try {
      await action();
    } catch (e) {
      setError(de.auth.errors[e instanceof AuthError ? e.code : 'unavailable']);
      setBusy(null);
    }
  };

  const submit = () => {
    // Easter egg: «horse» unlocks the secret stable (app/(auth)/stable.tsx) instead of signing in.
    if (mode === 'signIn' && isHorseLogin(email)) {
      setError(null);
      setStableOpen(true);
      return;
    }
    run('form', () => (mode === 'signIn' ? signIn(email, password) : signUp({ name, email, password })));
  };

  // ASSUMPTION: Apple/Google login is only a visual placeholder; it uses the demo account.
  const signInWithProvider = (kind: 'apple' | 'google') => run(kind, () => signIn(DEMO_EMAIL, DEMO_PASSWORD));

  const inputStyle = [typography.body, styles.inputText];

  return (
    <View style={styles.screen}>
      <Image loading="eager" source={ASSETS.background} style={StyleSheet.absoluteFill} contentFit="cover" />
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.brand}>
              <Image loading="eager" source={ASSETS.appIcon} style={styles.appIcon} contentFit="contain" />
              <Text style={[typography.display, { color: colors.ink }]}>{de.appName}</Text>
              <Text style={[typography.body, { color: colors.inkMuted }]}>{de.tagline}</Text>
            </View>

            {mode === 'signUp' && (
              <Field label={de.auth.name}>
                <View style={styles.input}>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    autoComplete="given-name"
                    textContentType="givenName"
                    style={inputStyle}
                  />
                </View>
              </Field>
            )}
            <Field label={de.auth.email}>
              <View style={styles.input}>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  style={inputStyle}
                />
              </View>
            </Field>
            <View style={styles.passwordBlock}>
              <Field label={de.auth.password}>
                <View style={styles.input}>
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
                    textContentType={mode === 'signIn' ? 'password' : 'newPassword'}
                    onSubmitEditing={submit}
                    style={inputStyle}
                  />
                  <Pressable
                    onPress={() => setShowPassword((v) => !v)}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? de.auth.hidePassword : de.auth.showPassword}
                  >
                    <TintedImage
                      source={ASSETS.eye}
                      style={styles.icon20}
                      tintColor={showPassword ? colors.basil : colors.ink}
                    />
                  </Pressable>
                </View>
              </Field>
              {mode === 'signIn' && (
                <Pressable
                  onPress={() => Alert.alert(de.auth.forgotTitle, de.auth.forgotText)}
                  accessibilityRole="button"
                  hitSlop={8}
                  style={styles.forgot}
                >
                  <Text style={[typography.label, { color: colors.basil }]}>{de.auth.forgotPassword}</Text>
                </Pressable>
              )}
            </View>

            {error && <Notice text={error} tone="tomato" icon="alert" />}

            <Button
              label={mode === 'signIn' ? de.auth.signIn : de.auth.signUp}
              onPress={submit}
              loading={busy === 'form'}
              disabled={busy !== null}
            />

            <View style={styles.divider}>
              <View style={styles.line} />
              <Text style={[typography.caption, { color: colors.inkMuted }]}>{de.auth.or}</Text>
              <View style={styles.line} />
            </View>

            <ProviderButton
              icon={ASSETS.apple}
              label={de.auth.withApple}
              loading={busy === 'apple'}
              disabled={busy !== null}
              onPress={() => signInWithProvider('apple')}
            />
            <ProviderButton
              icon={ASSETS.google}
              label={de.auth.withGoogle}
              loading={busy === 'google'}
              disabled={busy !== null}
              onPress={() => signInWithProvider('google')}
            />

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
      </SafeAreaView>
    </View>
  );
}

/** Apple and Google logos keep their original colours (Figma: «Nicht umfärben»). */
function ProviderButton({
  icon,
  label,
  loading,
  disabled,
  onPress,
}: {
  icon: number;
  label: string;
  loading: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return loading ? (
    <Button label={label} variant="secondary" loading onPress={onPress} />
  ) : (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.provider, (pressed || disabled) && { opacity: 0.7 }]}
    >
      <View style={styles.providerIcon}>
        <Image loading="eager" source={icon} style={styles.providerGlyph} contentFit="contain" />
      </View>
      <Text style={[typography.label, { color: colors.basil }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  flex: { flex: 1 },
  content: { paddingHorizontal: space[6], gap: space[4], paddingBottom: space[6] },
  brand: { alignItems: 'center', gap: space[2], paddingTop: 48, paddingBottom: space[6] },
  appIcon: { width: 72, height: 72, borderRadius: radius.lg },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.inkMuted,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  inputText: { flex: 1, color: colors.ink, padding: 0 },
  icon20: { width: 20, height: 20 },
  passwordBlock: { gap: space[2] },
  forgot: { alignSelf: 'flex-end' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  provider: {
    minHeight: 52,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.basil,
    backgroundColor: colors.surfaceRaised,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
  },
  providerIcon: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  providerGlyph: { width: 16.7, height: 16.7 },
  switchRow: { flexDirection: 'row', justifyContent: 'center', gap: space[1], paddingTop: space[2] },
  demo: { textAlign: 'center', color: colors.inkMuted },
});
