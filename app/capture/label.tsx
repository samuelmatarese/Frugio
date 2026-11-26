// Label scanner (Phase 3, Nr. 11, 12, 17): close-up of the printed date → readLabel.
// A plausible date replaces the estimate (source 'label'); the photo is deleted afterwards.
// ?key=… edits an item in the review screen, ?productId=… a saved product.

import { Feather } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AiErrorPanel } from '@/components/AiErrorPanel';
import { Button, Notice } from '@/components/ui';
import { applyExpiry, checkLabelDate, today, type DateType, type ExpiryDate } from '@/domain';
import { getAi } from '@/services/ai';
import { loadDemoImage } from '@/services/demoImages';
import { prepareImage, withTemporaryFiles } from '@/services/media';
import { useApp } from '@/state/AppProvider';
import { useReviewDraft } from '@/state/ReviewDraft';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

type Phase =
  | { kind: 'ready' }
  | { kind: 'reading' }
  | { kind: 'result'; date: string; type: DateType }
  | { kind: 'notFound' }
  | { kind: 'implausible' }
  | { kind: 'error'; error: unknown };

export default function LabelScreen() {
  const params = useLocalSearchParams<{ key?: string; productId?: string; target?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'ready' });
  const draft = useReviewDraft();
  const { products, updateProduct } = useApp();

  const read = async (
    takePicture: () => Promise<{ uri: string; width: number; height: number }>,
    keepOriginal: boolean,
  ) => {
    setPhase({ kind: 'reading' });
    try {
      const picture = await takePicture();
      // The bundled example photo must not be deleted; camera photos always are (Nr. 17).
      const label = await withTemporaryFiles(keepOriginal ? [] : [picture.uri], async () => {
        const imageBase64 = await prepareImage(picture.uri, picture.width, picture.height);
        return getAi().readLabel(imageBase64);
      });
      if (!label) return setPhase({ kind: 'notFound' });
      if (checkLabelDate(label.date, today()) !== 'ok') return setPhase({ kind: 'implausible' });
      setPhase({ kind: 'result', ...label });
    } catch (error) {
      setPhase({ kind: 'error', error });
    }
  };

  const shoot = () => {
    const current = camera.current;
    if (current) read(() => current.takePictureAsync({ quality: 0.8, shutterSound: false }), false);
  };

  const useExample = () => read(() => loadDemoImage('label'), true);

  const apply = async (date: string, type: DateType) => {
    const expiry: ExpiryDate = { date, type, source: 'label' };
    if (params.target === 'form') {
      draft.setFormLabel({ date, type });
    } else if (params.key) {
      draft.updateItem(params.key, { expiry });
    } else if (params.productId) {
      const product = products.find((p) => p.id === params.productId);
      if (product) await updateProduct(product.id, { expiry: applyExpiry(product.expiry, expiry) });
    }
    router.back();
  };

  const enterManually = () =>
    params.target === 'form'
      ? router.back()
      : router.replace({
          pathname: '/capture/manual',
          params: params.key ? { key: params.key } : params.productId ? { productId: params.productId } : {},
        });

  if (!permission) return <View style={styles.dark} />;

  return (
    <View style={styles.dark}>
      {permission.granted ? <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" /> : null}
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={de.common.close}
          >
            <Feather name="x" size={28} color={colors.onBasil} />
          </Pressable>
          <Text style={[typography.bodyStrong, { color: colors.onBasil }]}>{de.label.title}</Text>
          <View style={{ width: 28 }} />
        </View>

        {permission.granted ? (
          <View style={styles.frameWrap} pointerEvents="none">
            <View style={styles.frame} />
            <Text style={[typography.body, styles.hint]}>{de.label.hint}</Text>
          </View>
        ) : (
          <View style={styles.permission}>
            <Text style={[typography.body, { color: colors.onBasil }]}>{de.photo.permissionText}</Text>
            <Button label={de.photo.permissionButton} onPress={requestPermission} />
            <Button label={de.label.useExample} variant="secondary" onPress={useExample} />
          </View>
        )}

        <View style={styles.bottom}>
          {phase.kind === 'reading' && (
            <View style={styles.row}>
              <ActivityIndicator color={colors.onBasil} />
              <Text style={[typography.bodyStrong, { color: colors.onBasil }]}>{de.label.reading}</Text>
            </View>
          )}
          {phase.kind === 'result' && (
            <View style={styles.result}>
              <Text style={[typography.bodyStrong, { color: colors.ink }]}>
                {de.label.result(de.dateType[phase.type], de.format.longDate(phase.date))}
              </Text>
              <View style={styles.row}>
                <Button
                  label={de.label.again}
                  variant="secondary"
                  small
                  style={styles.flex}
                  onPress={() => setPhase({ kind: 'ready' })}
                />
                <Button
                  label={de.label.apply}
                  small
                  style={styles.flex}
                  onPress={() => apply(phase.date, phase.type)}
                />
              </View>
            </View>
          )}
          {(phase.kind === 'notFound' || phase.kind === 'implausible') && (
            <View style={styles.result}>
              <Notice text={phase.kind === 'notFound' ? de.label.notFound : de.label.implausible} />
              <View style={styles.row}>
                <Button
                  label={de.label.again}
                  variant="secondary"
                  small
                  style={styles.flex}
                  onPress={() => setPhase({ kind: 'ready' })}
                />
                <Button label={de.label.enterManually} small style={styles.flex} onPress={enterManually} />
              </View>
            </View>
          )}
          {phase.kind === 'error' && (
            <AiErrorPanel error={phase.error} onRetry={() => setPhase({ kind: 'ready' })} showManual={false} />
          )}
          {phase.kind === 'error' && (
            <Button label={de.label.enterManually} variant="secondary" small onPress={enterManually} />
          )}
          {phase.kind === 'ready' && permission.granted && (
            <Pressable
              onPress={shoot}
              accessibilityRole="button"
              accessibilityLabel={de.photo.shutter}
              style={styles.shutter}
            >
              <View style={styles.shutterInner} />
            </Pressable>
          )}
          {phase.kind === 'ready' && permission.granted && (
            <Pressable onPress={useExample} accessibilityRole="button" hitSlop={8}>
              <Text style={[typography.label, styles.exampleLink]}>{de.label.useExample}</Text>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  dark: { flex: 1, backgroundColor: colors.ink },
  overlay: { flex: 1, justifyContent: 'space-between' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: space[4] },
  permission: { padding: space[6], gap: space[4] },
  frameWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[4], padding: space[6] },
  frame: { width: '90%', height: 120, borderWidth: 3, borderColor: colors.onBasil, borderRadius: radius.lg },
  hint: { color: colors.onBasil, textAlign: 'center' },
  exampleLink: { color: colors.onBasil, textAlign: 'center', textDecorationLine: 'underline' },
  bottom: { padding: space[4], gap: space[4] - 4, alignItems: 'stretch' },
  row: { flexDirection: 'row', gap: space[2], alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  result: { backgroundColor: colors.surfaceRaised, borderRadius: radius.lg, padding: space[4], gap: space[4] - 4 },
  shutter: {
    alignSelf: 'center',
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: colors.onBasil,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.onBasil },
});
