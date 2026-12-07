// Camera easter egg: checks on the phone whether a photo mainly shows a face (algorithm «pico», no AI).
// The photo is shrunk to a small copy, decoded and searched; the small copy is deleted at once (Nr. 17).

import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';

import { parseCascade, showsFace, toGray, type Cascade } from '@/domain/faceDetection';

import { deleteLocalFile } from '../media';
import { FACEFINDER_BASE64 } from './facefinderCascade';

// ASSUMPTION: 240 px on the shorter side is enough for a face that fills a fifth of the photo and keeps the
// search well under 100 ms on a phone.
const SHORT_SIDE = 240;

let cascade: Cascade | null = null;

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function getFaceCascade(): Cascade {
  if (!cascade) cascade = parseCascade(base64ToBytes(FACEFINDER_BASE64));
  return cascade;
}

/** True if the JPEG mainly shows a face. */
export function jpegShowsFace(jpeg: Uint8Array): boolean {
  const { data, width, height } = decode(jpeg, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 4 });
  return showsFace(getFaceCascade(), toGray(data, width, height));
}

/**
 * Checks a photo for a face. Never throws: if anything goes wrong, the photo is treated as a normal
 * purchase photo and goes to the AI as before.
 */
export async function photoShowsFace(uri: string, width: number, height: number): Promise<boolean> {
  let small: string | null = null;
  try {
    const resize = width <= height ? { width: SHORT_SIDE } : { height: SHORT_SIDE };
    const result = await manipulateAsync(uri, [{ resize }], { compress: 0.8, format: SaveFormat.JPEG, base64: true });
    small = result.uri;
    return result.base64 ? jpegShowsFace(base64ToBytes(result.base64)) : false;
  } catch (error) {
    console.warn('face check failed', error);
    return false;
  } finally {
    deleteLocalFile(small);
  }
}
