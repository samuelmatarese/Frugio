// Login and sign-up on one screen (Nr. 15), redesign option C «One screen» (decision 2026-12-19).
// On top a small painted still life in warm light with Frugi as its painter, the name and what Frugio is for;
// right below the form, then Apple / Google as two quiet buttons. Returning users sign in without an extra step.
// Apple / Google do not contact Apple or Google: they sign in with the demo account (decision of the team,
// prototype only).

import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ICON_SOURCES } from '@/components/Icon';
import { PAINT_UI } from '@/components/assets';
import { FrugiSketch } from '@/components/Frugi';
import { Button, Notice } from '@/components/ui';
import { AuthError, BACKEND_KIND } from '@/data';
import { DEMO_EMAIL, DEMO_PASSWORD } from '@/data/mock';
import { isHorseLogin } from '@/domain/horseGame';
import { useApp } from '@/state/AppProvider';
import { setStableOpen, useStableOpen } from '@/state/secretStable';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';
import { TintedImage } from '@/components/TintedImage';

// The field's own edge shows focus; on the web the browser would draw a second ring inside it. React Native's
// types do not list outlineStyle «none», which react-native-web passes through to CSS.
const NO_WEB_RING = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

const ASSETS = {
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
  const [focused, setFocused] = useState<'name' | 'email' | 'password' | null>(null);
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

  const field = (key: 'name' | 'email' | 'password') => [styles.input, focused === key && styles.inputFocused];
  const focus = (key: 'name' | 'email' | 'password') => ({
    onFocus: () => setFocused(key),
    onBlur: () => setFocused((f) => (f === key ? null : f)),
  });
  const inputStyle = [typography.body, styles.inputText, NO_WEB_RING];

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.scene}>
              <View style={styles.light} />
              <Image loading="eager" source={PAINT_UI.stillLife} style={styles.painting} contentFit="contain" />
              <FrugiSketch mood="brush" height={64} style={styles.painter} />
            </View>
            <Text style={[typography.wordmark, styles.ink, styles.center]} accessibilityRole="header">
              {de.appName}
            </Text>
            <Text style={[typography.bodySmall, styles.muted, styles.center]}>{de.tagline}</Text>

            <View style={styles.form}>
              {mode === 'signUp' && (
                <Labeled label={de.auth.name}>
                  <View style={field('name')}>
                    <TextInput
                      value={name}
                      onChangeText={setName}
                      autoComplete="given-name"
                      textContentType="givenName"
                      style={inputStyle}
                      {...focus('name')}
                    />
                  </View>
                </Labeled>
              )}
              <Labeled label={de.auth.email}>
                <View style={field('email')}>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    placeholder={de.auth.emailPlaceholder}
                    placeholderTextColor={colors.inkFaint}
                    style={inputStyle}
                    {...focus('email')}
                  />
                </View>
              </Labeled>
              <Labeled label={de.auth.password}>
                <View style={field('password')}>
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
                    textContentType={mode === 'signIn' ? 'password' : 'newPassword'}
                    onSubmitEditing={submit}
                    style={inputStyle}
                    {...focus('password')}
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
                      tintColor={showPassword ? colors.ink : colors.inkMuted}
                    />
                  </Pressable>
                </View>
              </Labeled>
              {mode === 'signIn' && (
                <Pressable
                  onPress={() => Alert.alert(de.auth.forgotTitle, de.auth.forgotText)}
                  accessibilityRole="button"
                  hitSlop={8}
                  style={styles.forgot}
                >
                  <Text style={[typography.caption, styles.linkText]}>{de.auth.forgotPassword}</Text>
                </Pressable>
              )}

              {error && <Notice text={error} tone="tomato" icon="alert" />}

              <Button
                label={mode === 'signIn' ? de.auth.signIn : de.auth.signUp}
                onPress={submit}
                loading={busy === 'form'}
                disabled={busy !== null}
              />

              <View style={styles.or}>
                <View style={styles.orLine} />
                <Text style={[typography.caption, styles.faint]}>{de.auth.or}</Text>
                <View style={styles.orLine} />
              </View>
              <View style={styles.providers}>
                <ProviderButton
                  icon={ASSETS.apple}
                  tint
                  label={de.auth.apple}
                  accessibilityLabel={de.auth.withApple}
                  loading={busy === 'apple'}
                  disabled={busy !== null}
                  onPress={() => signInWithProvider('apple')}
                />
                <ProviderButton
                  icon={ASSETS.google}
                  label={de.auth.google}
                  accessibilityLabel={de.auth.withGoogle}
                  loading={busy === 'google'}
                  disabled={busy !== null}
                  onPress={() => signInWithProvider('google')}
                />
              </View>
            </View>

            <View style={styles.switchRow}>
              <Text style={[typography.bodySmall, styles.muted]}>
                {mode === 'signIn' ? de.auth.noAccount : de.auth.hasAccount}
              </Text>
              <Button
                label={mode === 'signIn' ? de.auth.signUp : de.auth.signIn}
                variant="link"
                small
                style={styles.inlineLink}
                onPress={() => {
                  setError(null);
                  setMode(mode === 'signIn' ? 'signUp' : 'signIn');
                }}
              />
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

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.labeled}>
      <Text style={[typography.caption, styles.muted]}>{label}</Text>
      {children}
    </View>
  );
}

/** Apple and Google as two quiet buttons side by side (the Google «G» keeps its colours). */
function ProviderButton({
  icon,
  label,
  accessibilityLabel,
  loading,
  disabled,
  onPress,
  tint = false,
}: {
  icon: number;
  label: string;
  accessibilityLabel: string;
  loading: boolean;
  disabled: boolean;
  onPress: () => void;
  tint?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.provider, pressed && styles.pressed]}
    >
      {loading ? (
        <ActivityIndicator color={colors.ink} />
      ) : (
        <>
          {tint ? (
            <TintedImage source={icon} tintColor={colors.ink} style={styles.providerGlyph} />
          ) : (
            <Image loading="eager" source={icon} style={styles.providerGlyph} contentFit="contain" />
          )}
          <Text style={[typography.label, styles.ink]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  flex: { flex: 1 },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  faint: { color: colors.inkFaint },
  center: { textAlign: 'center' },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: space[6], paddingVertical: space[6] },
  scene: { alignItems: 'center', justifyContent: 'center', height: 176 },
  // Warm light behind the still life: a soft blurred oval (boxShadow, works on iOS, Android and the web).
  light: {
    position: 'absolute',
    width: 150,
    height: 110,
    borderRadius: 999,
    backgroundColor: 'rgba(245, 209, 140, 0.10)',
    boxShadow: '0 0 70px 50px rgba(245, 209, 140, 0.13)',
  },
  painting: { width: 176, height: 176 },
  painter: { position: 'absolute', right: 58, bottom: 2 },
  form: { gap: 12, marginTop: 22 },
  labeled: { gap: 6 },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    backgroundColor: colors.raised,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(243, 239, 230, 0.16)',
    paddingHorizontal: 14,
    minHeight: 46,
  },
  inputFocused: { borderColor: 'rgba(239, 230, 210, 0.7)' },
  inputText: { flex: 1, color: colors.ink, padding: 0, paddingVertical: 11 },
  icon20: { width: 20, height: 20 },
  forgot: { alignSelf: 'flex-end', marginTop: -4 },
  linkText: { color: colors.link, textDecorationLine: 'underline', textDecorationColor: colors.linkLine },
  or: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  orLine: { flex: 1, height: 1, backgroundColor: colors.border },
  providers: { flexDirection: 'row', gap: 10 },
  provider: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.niche,
    borderWidth: 1,
    borderColor: 'rgba(243, 239, 230, 0.14)',
  },
  pressed: { opacity: 0.75 },
  providerGlyph: { width: 17, height: 17 },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: space[1],
    paddingTop: space[6],
  },
  inlineLink: { minHeight: 0, paddingVertical: 0 },
  demo: { textAlign: 'center', color: colors.inkFaint, marginTop: space[2] },
});
