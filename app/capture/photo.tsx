// Purchase by photo (Phase 2, Nr. 1, 4, 16, 17), Figma «03 · Kamera»: camera, gallery or example photo
// → AI → review screen. The photo is deleted in a finally block, also on errors.
// The animated scan line runs in the viewfinder and while Frugio reads the photo. While reading, the photo
// itself (camera shot, gallery picture or example) is shown in the viewfinder, so it is clear what is read.
// Easter egg: if the photo mainly shows a face, an algorithm on the phone spots it (no AI call) and Frugio
// «estimates the expiry date» of the person instead. Nothing is added to the inventory.

import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AiErrorPanel } from '@/components/AiErrorPanel';
import { ICON_SOURCES } from '@/components/Icon';
import { ScanFrame } from '@/components/ScanFrame';
import { Badge, Button, goBack, Notice } from '@/components/ui';
import { today, type RecognitionResult } from '@/domain';
import { getAi } from '@/services/ai';
import { buildReviewItems } from '@/services/capture';
import { photoShowsFace } from '@/services/face';
import { loadDemoImage } from '@/services/demoImages';
import { isAcceptedImage, prepareImage, withTemporaryFiles } from '@/services/media';
import { useReviewDraft } from '@/state/ReviewDraft';
import { de } from '@/strings/de';
import { darkColors, radius, space, typography } from '@/theme';
import { TintedImage } from '@/components/TintedImage';

const ICON = {
  x: ICON_SOURCES.x,
  check: ICON_SOURCES.check,
  flash: ICON_SOURCES.flash,
  image: ICON_SOURCES.image,
  pen: ICON_SOURCES.pen,
};

// ASSUMPTION: a person «keeps» for about 45 more years; the joke only needs a believable far-away year.
const HUMAN_SHELF_LIFE_YEARS = 45;

// ASSUMPTION: show «Kassenzettel erkannt» briefly before the review screen opens (not counted in the
// duration shown in dev mode, Nr. 16).
const RECOGNIZED_PAUSE_MS = 700;

type Phase =
  | { kind: 'ready' }
  | { kind: 'working' }
  | { kind: 'recognized'; imageType: NonNullable<RecognitionResult['imageType']> }
  | { kind: 'face' }
  | { kind: 'error'; error: unknown }
  | { kind: 'wrongFormat' };

export default function PhotoScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'ready' });
  const [torch, setTorch] = useState(false);
  /** Photo being read, shown in the viewfinder; null when the live camera is shown. */
  const [still, setStill] = useState<string | null>(null);
  const draft = useReviewDraft();
  const insets = useSafeAreaInsets();

  const busy = phase.kind === 'working' || phase.kind === 'recognized';

  const evaluate = async (
    picture: { uri: string; width: number; height: number },
    startedAt: number,
    { keepOriginal = false } = {},
  ) => {
    setStill(picture.uri);
    try {
      // The bundled example photo must not be deleted; camera and gallery copies always are (Nr. 17).
      const outcome = await withTemporaryFiles(keepOriginal ? [] : [picture.uri], async () => {
        // The bundled example is a receipt, so the face check is skipped for it.
        if (!keepOriginal && (await photoShowsFace(picture.uri, picture.width, picture.height))) return null;
        const imageBase64 = await prepareImage(picture.uri, picture.width, picture.height);
        const recognized = await getAi().recognizeProducts({ imageBase64, format: 'jpeg' });
        return { result: recognized, items: await buildReviewItems(recognized, today()) };
      });
      if (!outcome) {
        // The photo is already deleted here (Nr. 17).
        setStill(null);
        setPhase({ kind: 'face' });
        return;
      }
      const { result, items } = outcome;
      const durationMs = Date.now() - startedAt;
      setPhase({ kind: 'recognized', imageType: result.imageType ?? 'receipt' });
      await new Promise((resolve) => setTimeout(resolve, RECOGNIZED_PAUSE_MS));
      draft.start({
        captureMethod: 'photo',
        retailer: result.retailer,
        imageType: result.imageType,
        ignoredItems: result.ignoredItems,
        items,
        durationMs,
      });
      router.replace('/capture/review');
    } catch (error) {
      // Camera and gallery copies are already deleted (Nr. 17): back to the live camera.
      setStill(null);
      setPhase({ kind: 'error', error });
    }
  };

  const shoot = async () => {
    if (!camera.current || busy) return;
    const startedAt = Date.now();
    setPhase({ kind: 'working' });
    try {
      const picture = await camera.current.takePictureAsync({ quality: 0.8, shutterSound: false });
      setTorch(false);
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
    if (busy) return;
    const startedAt = Date.now();
    setPhase({ kind: 'working' });
    try {
      await evaluate(await loadDemoImage('receipt'), startedAt, { keepOriginal: true });
    } catch (error) {
      setPhase({ kind: 'error', error });
    }
  };

  if (!permission) return <View style={styles.screen} />;
  const granted = permission.granted;

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <View style={styles.preview}>
          {granted && <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} />}
          {still && (
            <Image
              loading="eager"
              source={{ uri: still }}
              style={[StyleSheet.absoluteFill, styles.still]}
              contentFit="contain"
              accessibilityIgnoresInvertColors
            />
          )}
          {(granted || busy) && <ScanFrame />}

          <View style={styles.topBar}>
            <Pressable
              onPress={() => goBack()}
              style={styles.roundButton}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={de.common.close}
            >
              <TintedImage source={ICON.x} style={styles.icon22} tintColor={darkColors.ink} />
            </Pressable>
            {phase.kind === 'working' && (
              <View style={styles.chip}>
                <ActivityIndicator size="small" color={darkColors.ink} />
                <Text style={[typography.label, styles.ink]}>{de.photo.recognizing}</Text>
              </View>
            )}
            {phase.kind === 'recognized' && (
              <View style={styles.chip}>
                <TintedImage source={ICON.check} style={styles.icon16} tintColor={darkColors.ink} />
                <Text style={[typography.label, styles.ink]}>{de.photo.recognized[phase.imageType]}</Text>
              </View>
            )}
            {granted ? (
              <Pressable
                onPress={() => setTorch((on) => !on)}
                style={[styles.roundButton, torch && styles.roundButtonOn]}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={torch ? de.photo.flashOff : de.photo.flashOn}
                accessibilityState={{ selected: torch }}
              >
                <TintedImage
                  source={ICON.flash}
                  style={styles.icon22}
                  tintColor={torch ? darkColors.surface : darkColors.ink}
                />
              </Pressable>
            ) : (
              <View style={styles.roundPlaceholder} />
            )}
          </View>

          {!granted && !busy && phase.kind !== 'face' && (
            <View style={styles.permission}>
              <Text style={[typography.title, styles.ink]}>{de.photo.permissionTitle}</Text>
              <Text style={[typography.body, styles.ink]}>{de.photo.permissionText}</Text>
              <Button label={de.photo.permissionButton} onPress={requestPermission} />
              <Button label={de.photo.exampleButton} variant="secondary" onPress={useExample} />
            </View>
          )}

          {phase.kind === 'face' && (
            <View style={styles.overlayBottom}>
              <View style={styles.faceCard} accessibilityLiveRegion="polite">
                <Text style={[typography.title, styles.ink]}>{de.photo.face.title}</Text>
                <Text style={[typography.bodySmall, styles.muted]}>{de.photo.face.category}</Text>
                <View style={styles.faceExpiry}>
                  <Text style={[typography.bodyStrong, styles.ink]}>
                    {de.photo.face.expiry(Number(today().slice(0, 4)) + HUMAN_SHELF_LIFE_YEARS)}
                  </Text>
                  <Badge label={de.photo.face.estimate} />
                </View>
                <Notice text={de.photo.face.check} />
                <Text style={[typography.caption, styles.muted]}>{de.photo.face.deleted}</Text>
                <Button label={de.photo.face.retry} onPress={() => setPhase({ kind: 'ready' })} />
              </View>
            </View>
          )}

          {(phase.kind === 'error' || phase.kind === 'wrongFormat') && (
            <View style={styles.overlayBottom}>
              {phase.kind === 'error' ? (
                <AiErrorPanel error={phase.error} onRetry={() => setPhase({ kind: 'ready' })} />
              ) : (
                <Notice text={de.photo.wrongFormat} tone="tomato" icon="alert" />
              )}
            </View>
          )}
        </View>

        <View style={[styles.controls, { paddingBottom: space[6] + insets.bottom }]}>
          <Text style={[typography.bodySmall, styles.muted, styles.center]}>{de.photo.hint}</Text>
          {/* Kept in the layout while reading, so the viewfinder does not jump. */}
          <Pressable
            onPress={useExample}
            disabled={!granted || busy}
            accessibilityRole="button"
            accessibilityElementsHidden={!granted || busy}
            hitSlop={8}
            style={{ opacity: granted && !busy ? 1 : 0 }}
          >
            <Text style={[typography.caption, styles.muted, styles.link]}>{de.photo.useExample}</Text>
          </Pressable>
          <View style={styles.actions}>
            <Action icon={ICON.image} label={de.photo.gallery} onPress={pickFromGallery} disabled={busy} />
            <Pressable
              onPress={shoot}
              disabled={!granted || busy}
              accessibilityRole="button"
              accessibilityLabel={de.photo.shutter}
              style={({ pressed }) => [styles.shutter, (pressed || !granted || busy) && styles.dimmed]}
            >
              <View style={styles.shutterInner} />
            </Pressable>
            <Action
              icon={ICON.pen}
              label={de.photo.manual}
              onPress={() => router.replace('/capture/manual')}
              disabled={busy}
            />
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

function Action({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: number;
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={[styles.action, disabled && styles.dimmed]}
    >
      <View style={styles.actionIcon}>
        <TintedImage source={icon} style={styles.icon22} tintColor={darkColors.ink} />
      </View>
      <Text style={[typography.caption, styles.muted]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: darkColors.surface },
  flex: { flex: 1 },
  ink: { color: darkColors.ink },
  muted: { color: darkColors.inkMuted },
  center: { textAlign: 'center' },
  link: { textDecorationLine: 'underline' },
  dimmed: { opacity: 0.5 },
  icon16: { width: 16, height: 16 },
  icon22: { width: 22, height: 22 },
  preview: { flex: 1, backgroundColor: darkColors.surfaceRaised, overflow: 'hidden' },
  still: { backgroundColor: darkColors.surfaceRaised },
  topBar: {
    position: 'absolute',
    // above the permission panel and the overlays, which come later in the tree and would cover the close button
    zIndex: 2,
    top: 12,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: space[2],
  },
  roundButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: darkColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundButtonOn: { backgroundColor: darkColors.ink },
  roundPlaceholder: { width: 40, height: 40 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    backgroundColor: darkColors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  permission: { flex: 1, justifyContent: 'center', padding: space[6], gap: space[4] },
  overlayBottom: { position: 'absolute', left: space[4], right: space[4], bottom: space[4] },
  faceCard: { backgroundColor: darkColors.surface, borderRadius: radius.lg, padding: 20, gap: 12 },
  faceExpiry: { flexDirection: 'row', alignItems: 'center', gap: space[2], flexWrap: 'wrap' },
  controls: { paddingTop: space[4], paddingHorizontal: 28, gap: space[4], alignItems: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' },
  action: { width: 64, alignItems: 'center', gap: 6 },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: darkColors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: radius.pill,
    borderWidth: 4,
    borderColor: darkColors.ink,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 60, height: 60, borderRadius: radius.pill, backgroundColor: darkColors.ink },
});
