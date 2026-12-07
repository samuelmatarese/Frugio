// Example photos for demos and tests without camera access (fictional, anonymised data).
// The same image goes through the normal flow: shrink → AI → review screen.
// Bundled images are never deleted; only the shrunk copy is (see prepareImage).

import { Asset } from 'expo-asset';

const SOURCES = {
  receipt: require('../../assets/demo/receipt.jpg'),
} as const;

export async function loadDemoImage(kind: keyof typeof SOURCES): Promise<{ uri: string; width: number; height: number }> {
  const asset = await Asset.fromModule(SOURCES[kind]).downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  // ASSUMPTION: size of the generated image in assets/demo/, used if the asset does not report it.
  const fallback = { width: 900, height: 1400 };
  return { uri, width: asset.width ?? fallback.width, height: asset.height ?? fallback.height };
}
