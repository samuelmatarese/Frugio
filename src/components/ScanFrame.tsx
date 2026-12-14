// Camera viewfinder from Figma «03 · Kamera»: darkened surroundings, frame with white corners and the
// animated «Scanlinie» (runs up and down automatically, 1.6 s per direction as in the Figma prototype).
// Geometry from Figma (preview 390 × 620): frame 310 × 476 at top 96, scan area inset 20 / 18 px.
// The darkening is built with a wide border around the frame, so it fits every screen size.

import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { darkColors } from '@/theme';
import { NATIVE_DRIVER } from './motion';

const FIGMA = { width: 390, height: 620, frameWidth: 310, frameHeight: 476, frameTop: 96 };
const RADIUS = 24;
const SCRIM = 1200; // wide enough to cover any screen around the frame
const SCAN_INSET = { x: 20, y: 18 };
const LINE_HEIGHT = 48; // assets/camera/scan-line.svg (glow + line)
const DURATION = 1600;

const CORNERS = require('../../assets/camera/corners.svg');
const SCAN_LINE = require('../../assets/camera/scan-line.svg');

export function ScanFrame({ scanning = true }: { scanning?: boolean }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!scanning) {
      progress.stopAnimation();
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, {
          toValue: 1,
          duration: DURATION,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.timing(progress, {
          toValue: 0,
          duration: DURATION,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: NATIVE_DRIVER,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [scanning, progress]);

  const onLayout = (e: LayoutChangeEvent) => setSize(e.nativeEvent.layout);

  // Scale the Figma frame to the available preview; keep it centred horizontally.
  const scaleY = size.height / FIGMA.height;
  const frameHeight = FIGMA.frameHeight * scaleY;
  const frameWidth = Math.min(
    FIGMA.frameWidth * (size.width / FIGMA.width),
    frameHeight * (FIGMA.frameWidth / FIGMA.frameHeight),
  );
  const frameTop = FIGMA.frameTop * scaleY;
  const frameLeft = (size.width - frameWidth) / 2;
  const scanHeight = frameHeight - SCAN_INSET.y * 2;
  const travel = Math.max(0, scanHeight - LINE_HEIGHT);

  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {size.width > 0 && (
        <>
          {/* Darkened surroundings with a rounded hole for the frame («Abdunklung»). */}
          <View
            style={{
              position: 'absolute',
              left: frameLeft - SCRIM,
              top: frameTop - SCRIM,
              width: frameWidth + SCRIM * 2,
              height: frameHeight + SCRIM * 2,
              borderWidth: SCRIM,
              borderRadius: SCRIM + RADIUS,
              borderColor: darkColors.scrim,
            }}
          />
          <View style={[styles.frame, { left: frameLeft, top: frameTop, width: frameWidth, height: frameHeight }]}>
            <View style={[styles.scanArea, { height: scanHeight }]}>
              {scanning && (
                <Animated.View
                  style={{
                    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, travel] }) }],
                  }}
                >
                  <Image
                    loading="eager"
                    source={SCAN_LINE}
                    style={{ width: '100%', height: LINE_HEIGHT }}
                    contentFit="fill"
                  />
                </Animated.View>
              )}
            </View>
          </View>
          {/* White corners («Ecken», 318 × 484 incl. 4 px around the frame). */}
          <Image
            loading="eager"
            source={CORNERS}
            style={{
              position: 'absolute',
              left: frameLeft - 4,
              top: frameTop - 4,
              width: frameWidth + 8,
              height: frameHeight + 8,
            }}
            contentFit="fill"
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
    borderRadius: RADIUS,
    borderWidth: 1,
    borderColor: darkColors.frame,
    overflow: 'hidden',
  },
  scanArea: { marginHorizontal: SCAN_INSET.x, marginTop: SCAN_INSET.y, overflow: 'hidden' },
});
