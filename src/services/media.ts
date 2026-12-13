// Photos and audio recordings are deleted right after the evaluation, also on errors (Nr. 17).
// Always use withTemporaryFile so the delete sits in a finally block.

import { File } from 'expo-file-system';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

/** Deletes a local file; never throws. */
export function deleteLocalFile(uri: string | null | undefined): void {
  if (!uri) return;
  // In the browser a photo is only an object URL in memory (no file system): releasing it is the delete.
  if (Platform.OS === 'web') {
    if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
    return;
  }
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn('deleteLocalFile failed', error);
  }
}

/** Runs `work` and deletes every given file afterwards, whether it worked or not. */
export async function withTemporaryFiles<T>(uris: (string | null | undefined)[], work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } finally {
    for (const uri of uris) deleteLocalFile(uri);
  }
}

// Phase 2: long side max. 1600 px, JPEG quality 0.7, so the upload stays fast (Nr. 16).
const MAX_SIDE = 1600;
const JPEG_QUALITY = 0.7;

/**
 * Shrinks a photo and returns it as Base64 JPEG. The resized copy is deleted at once;
 * the original is deleted by the caller via withTemporaryFiles.
 */
export async function prepareImage(uri: string, width: number, height: number): Promise<string> {
  const resize = width >= height ? { width: Math.min(width, MAX_SIDE) } : { height: Math.min(height, MAX_SIDE) };
  const result = await manipulateAsync(uri, [{ resize }], {
    compress: JPEG_QUALITY,
    format: SaveFormat.JPEG,
    base64: true,
  });
  deleteLocalFile(result.uri);
  if (!result.base64) throw new Error('image could not be encoded');
  return result.base64;
}

/** Reads a local file as Base64 (audio for Variant A). */
export async function readBase64(uri: string): Promise<string> {
  return new File(uri).base64();
}

/** Only PNG and JPEG are accepted (Nr. 1). */
export function isAcceptedImage(mimeType: string | null | undefined, uri: string): boolean {
  if (mimeType) return mimeType === 'image/jpeg' || mimeType === 'image/png' || mimeType === 'image/jpg';
  return /\.(jpe?g|png)$/i.test(uri);
}
