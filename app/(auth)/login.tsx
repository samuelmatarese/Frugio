// Welcome, login and sign-up (Nr. 15), redesign «Willkommen».
// First a calm welcome: the name, the painted still life with Frugi as its painter, his sentence, one cream
// «Loslegen» and Apple / Google as links. The fields come only in the next step.
// Apple / Google do not contact Apple or Google: they sign in with the demo account (decision of the team,
// prototype only).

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
import { PAINT_UI } from '@/components/assets';
import { Em, FrugiSays, FrugiSketch } from '@/components/Frugi';
import { Button, Field, Notice } from '@/components/ui';
import { AuthError, BACKEND_KIND } from '@/data';
import { DEMO_EMAIL, DEMO_PASSWORD } from '@/data/mock';
import { isHorseLogin } from '@/domain/horseGame';
import { useApp } from '@/state/AppProvider';
import { setStableOpen, useStableOpen } from '@/state/secretStable';
import { de } from '@/strings/de';
import { colors, freshness, radius, space, typography } from '@/theme';
import { TintedImage } from '@/components/TintedImage';

const ASSETS = {
  eye: ICON_SOURCES.eye,
  apple: require('../../assets/login/logo-apple.svg'),
  google: require('../../assets/login/logo-google.svg'),
};

export default function LoginScreen() {
  const { signIn, signUp } = useApp();
  const [mode, setMode] = useState<'welcome' | 'signIn' | 'signUp'>('welcome');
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

  if (mode === 'welcome') {
    return (
      <View style={styles.screen}>
        <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
          <View style={styles.welcome}>
            <View style={styles.brand}>
              <Text style={[typography.caption, styles.muted]}>{de.auth.welcome}</Text>
              <Text style={[typography.wordmark, styles.ink]} accessibilityRole="header">
                {de.appName}
              </Text>
            </View>
            <View style={styles.stillLife}>
              <Image loading="eager" source={PAINT_UI.stillLife} style={styles.painting} contentFit="contain" />
              <FrugiSketch mood="brush" height={96} style={styles.painter} />
            </View>
            <View style={styles.sayWrap}>
              <View style={styles.say}>
                <Text style={[typography.voiceSmall, styles.ink]}>
                  {de.auth.welcomeSay[0]}
                  <Em color={freshness.fresh}>{de.auth.welcomeSay[1]}</Em>
                  {de.auth.welcomeSay[2]}
                </Text>
              </View>
            </View>
            <View style={styles.flex} />
            <Button label={de.auth.start} onPress={() => setMode('signUp')} style={styles.wide} />
            <View style={styles.providers}>
              <ProviderLink icon={ASSETS.apple} tint label={de.auth.apple} loading={busy === 'apple'} onPress={() => signInWithProvider('apple')} />
              <ProviderLink icon={ASSETS.google} label={de.auth.google} loading={busy === 'google'} onPress={() => signInWithProvider('google')} />
            </View>
            <View style={styles.switchRow}>
              <Text style={[typography.bodySmall, styles.muted]}>{de.auth.already}</Text>
              <Button label={de.auth.signIn} variant="link" small onPress={() => setMode('signIn')} style={styles.inlineLink} />
            </View>
            {error && <Notice text={error} tone="tomato" icon="alert" />}
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const inputStyle = [typography.body, styles.inputText];

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Button
              label={de.auth.back}
              variant="link"
              small
              onPress={() => {
                setError(null);
                setMode('welcome');
              }}
              style={styles.back}
            />
            <FrugiSays mood="frugi" bubble size="small">
              {mode === 'signIn' ? de.auth.signInSay : de.auth.signUpSay}
            </FrugiSays>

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
                      tintColor={showPassword ? colors.ink : colors.inkMuted}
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
                  <Text style={[typography.caption, styles.linkText]}>{de.auth.forgotPassword}</Text>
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

            <View style={styles.switchRow}>
              <Text style={[typography.bodySmall, { color: colors.inkMuted }]}>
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

/** Apple and Google as text links with their logos (the Google «G» keeps its colours). */
function ProviderLink({
  icon,
  label,
  loading,
  onPress,
  tint = false,
}: {
  icon: number;
  label: string;
  loading: boolean;
  onPress: () => void;
  tint?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={loading} accessibilityRole="button" hitSlop={8} style={styles.provider}>
      {tint ? (
        <TintedImage source={icon} tintColor={colors.ink} style={styles.providerGlyph} />
      ) : (
        <Image loading="eager" source={icon} style={styles.providerGlyph} contentFit="contain" />
      )}
      <Text style={[typography.bodySmall, styles.linkText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  flex: { flex: 1 },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  welcome: { flex: 1, paddingHorizontal: space[6], paddingBottom: space[4] },
  brand: { alignItems: 'center', paddingTop: 36 },
  stillLife: { alignItems: 'center', marginTop: 12, height: 250 },
  painting: { width: 300, height: 250 },
  painter: { position: 'absolute', right: 6, bottom: 0 },
  sayWrap: { alignItems: 'flex-end', marginTop: -8 },
  say: {
    maxWidth: 270,
    backgroundColor: colors.raised,
    borderRadius: 14,
    borderTopRightRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  wide: { alignSelf: 'stretch' },
  providers: { flexDirection: 'row', justifyContent: 'space-around', marginTop: space[4] },
  provider: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 6 },
  providerGlyph: { width: 15, height: 15 },
  linkText: { color: colors.link, textDecorationLine: 'underline', textDecorationColor: colors.linkLine },
  content: { paddingHorizontal: space[6], gap: space[4], paddingBottom: space[6], paddingTop: space[2] },
  back: { alignSelf: 'flex-start' },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    backgroundColor: colors.niche,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  inputText: { flex: 1, color: colors.ink, padding: 0 },
  icon20: { width: 20, height: 20 },
  passwordBlock: { gap: space[2] },
  forgot: { alignSelf: 'flex-end' },
  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space[1], paddingTop: space[2] },
  inlineLink: { minHeight: 0, paddingVertical: 0 },
  demo: { textAlign: 'center', color: colors.inkFaint },
});
