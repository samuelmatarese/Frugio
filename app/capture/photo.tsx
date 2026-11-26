// Purchase by photo (Phase 2, Nr. 1, 4, 16, 17): camera or gallery → AI → review screen.
// The photo is deleted in a finally block, also on errors.

import { Feather } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AiErrorPanel } from '@/components/AiErrorPanel';
import { Button, Notice } from '@/components/ui';
import { today } from '@/domain';
import { getAi } from '@/services/ai';
import { buildReviewItems } from '@/services/capture';
import { loadDemoImage } from '@/services/demoImages';
import { isAcceptedImage, prepareImage, withTemporaryFiles } from '@/services/media';
import { useReviewDraft } from '@/state/ReviewDraft';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

type Phase = { kind: 'ready' } | { kind: 'working' } | { kind: 'error'; error: unknown } | { kind: 'wrongFormat' };

export default function PhotoScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'ready' });
  const draft = useReviewDraft();

  const evaluate = async (
    picture: { uri: string; width: number; height: number },
    startedAt: number,
    { keepOriginal = false } = {},
  ) => {
    try {
      // The bundled example photo must not be deleted; camera and gallery copies always are (Nr. 17).
      const items = await withTemporaryFiles(keepOriginal ? [] : [picture.uri], async () => {
        const imageBase64 = await prepareImage(picture.uri, picture.width, picture.height);
        const result = await getAi().recognizeProducts({ imageBase64, format: 'jpeg' });
        return { result, items: await buildReviewItems(result, today()) };
      });
      draft.start({
        captureMethod: 'photo',
        retailer: items.result.retailer,
        imageType: items.result.imageType,
        ignoredItems: items.result.ignoredItems,
        items: items.items,
        durationMs: Date.now() - startedAt,
      });
      router.replace('/capture/review');
    } catch (error) {
      setPhase({ kind: 'error', error });
    }
  };

  const shoot = async () => {
    if (!camera.current || phase.kind === 'working') return;
    const startedAt = Date.now();
    setPhase({ kind: 'working' });
    try {
      const picture = await camera.current.takePictureAsync({ quality: 0.8, shutterSound: false });
      await evaluate(picture, startedAt);
    } catch (error) {
      setPhase({ kind: 'error', error });
    }
  };

  const pickFromGallery = async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    if (!isAcceptedImage(asset.mimeType, asset.uri)) {
      setPhase({ kind: 'wrongFormat' });
      return;
    }
    const startedAt = Date.now();
    setPhase({ kind: 'working' });
    // The picker hands out a copy in the app cache; that copy is deleted, never the gallery photo.
    await evaluate(asset, startedAt);
  };

  const useExample = async () => {
    if (phase.kind === 'working') return;
    const startedAt = Date.now();
    setPhase({ kind: 'working' });
    try {
      await evaluate(await loadDemoImage('receipt'), startedAt, { keepOriginal: true });
    } catch (error) {
      setPhase({ kind: 'error', error });
    }
  };

  if (!permission) return <View style={styles.dark} />;

  return (
    <View style={styles.dark}>
      {permission.granted ? (
        <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
      ) : null}
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel={de.common.close}>
            <Feather name="x" size={28} color={colors.onBasil} />
          </Pressable>
        </View>

        {!permission.granted ? (
          <View style={styles.permission}>
            <Text style={[typography.title, { color: colors.onBasil }]}>{de.photo.permissionTitle}</Text>
            <Text style={[typography.body, { color: colors.onBasil }]}>{de.photo.permissionText}</Text>
            <Button label={de.photo.permissionButton} onPress={requestPermission} />
            <Button label={de.photo.exampleButton} variant="secondary" onPress={useExample} />
          </View>
        ) : (
          <View style={styles.frameWrap} pointerEvents="none">
            <View style={styles.frame} />
          </View>
        )}

        <View style={styles.bottom}>
          {phase.kind === 'working' && (
            <View style={styles.working}>
              <ActivityIndicator color={colors.onBasil} />
              <Text style={[typography.bodyStrong, { color: colors.onBasil }]}>{de.photo.recognizing}</Text>
            </View>
          )}
          {phase.kind === 'error' && <AiErrorPanel error={phase.error} onRetry={() => setPhase({ kind: 'ready' })} />}
          {phase.kind === 'wrongFormat' && <Notice text={de.photo.wrongFormat} tone="tomato" icon="alert-circle" />}
          {phase.kind !== 'working' && phase.kind !== 'error' && (
            <Text style={[typography.body, styles.hint]}>{de.photo.hint}</Text>
          )}
          {permission.granted && phase.kind !== 'working' && (
            <Pressable onPress={useExample} accessibilityRole="button" hitSlop={8}>
              <Text style={[typography.label, styles.exampleLink]}>{de.photo.useExample}</Text>
            </Pressable>
          )}
          <View style={styles.controls}>
            <ControlButton icon="image" label={de.photo.gallery} onPress={pickFromGallery} disabled={phase.kind === 'working'} />
            <Pressable
              onPress={shoot}
              disabled={!permission.granted || phase.kind === 'working'}
              accessibilityRole="button"
              accessibilityLabel={de.photo.shutter}
              style={({ pressed }) => [styles.shutter, pressed && { opacity: 0.7 }]}
            >
              <View style={styles.shutterInner} />
            </Pressable>
            <ControlButton
              icon="edit-3"
              label={de.photo.manual}
              onPress={() => router.replace('/capture/manual')}
              disabled={phase.kind === 'working'}
            />
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

function ControlButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: 'image' | 'edit-3';
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={[styles.control, disabled && { opacity: 0.5 }]}>
      <View style={styles.controlIcon}>
        <Feather name={icon} size={22} color={colors.onBasil} />
      </View>
      <Text style={[typography.caption, { color: colors.onBasil }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  dark: { flex: 1, backgroundColor: colors.ink },
  overlay: { flex: 1, justifyContent: 'space-between' },
  topBar: { flexDirection: 'row', padding: space[4] },
  permission: { padding: space[6], gap: space[4] },
  frameWrap: { flex: 1, padding: space[6] },
  frame: { flex: 1, borderWidth: 2, borderColor: 'rgba(255,255,255,0.8)', borderRadius: radius.lg, borderStyle: 'dashed' },
  bottom: { padding: space[4], gap: space[4], backgroundColor: 'rgba(28, 38, 33, 0.85)' },
  hint: { color: colors.onBasil, textAlign: 'center' },
  exampleLink: { color: colors.onBasil, textAlign: 'center', textDecorationLine: 'underline' },
  working: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space[2] },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  control: { alignItems: 'center', gap: space[1], width: 72 },
  controlIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutter: {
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
