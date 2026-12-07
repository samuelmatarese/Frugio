// Face detection for the camera easter egg: if a face is photographed instead of a receipt, Frugio jokes
// instead of asking the AI. Port of pico (N. Markuš et al., «Object Detection with Pixel Intensity
// Comparisons Organized in Decision Trees», 2013), MIT License, Copyright (c) 2013 Nenad Markus,
// https://github.com/nenadmarkus/pico. Runs on the phone, no AI and no network.

export interface Cascade {
  depth: number;
  trees: number;
  /** Per tree: (2^depth - 1) × 4 signed bytes (pixel pair offsets), then 2^depth leaf values, then threshold. */
  codes: Int8Array;
  leaves: Float32Array;
  thresholds: Float32Array;
}

/** Grayscale image, one byte per pixel, row by row. */
export interface GrayImage {
  pixels: Uint8Array;
  width: number;
  height: number;
}

/** Centre (row, column), size and confidence of a detection. */
export interface Detection {
  row: number;
  col: number;
  size: number;
  score: number;
}

/** Reads the binary cascade format of pico (little endian, as in the file «facefinder»). */
export function parseCascade(bytes: Uint8Array): Cascade {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const depth = view.getInt32(8, true);
  const trees = view.getInt32(12, true);
  const nodes = (1 << depth) - 1;
  const leafCount = 1 << depth;
  const codes = new Int8Array(trees * 4 * leafCount);
  const leaves = new Float32Array(trees * leafCount);
  const thresholds = new Float32Array(trees);
  let p = 16;
  for (let t = 0; t < trees; t++) {
    // Node 0 is unused, so node idx sits at offset 4 × idx like in the C code (ptree - 4).
    for (let i = 0; i < 4 * nodes; i++) codes[t * 4 * leafCount + 4 + i] = view.getInt8(p + i);
    p += 4 * nodes;
    for (let i = 0; i < leafCount; i++) leaves[t * leafCount + i] = view.getFloat32(p + 4 * i, true);
    p += 4 * leafCount;
    thresholds[t] = view.getFloat32(p, true);
    p += 4;
  }
  if (p !== bytes.byteLength) throw new Error('unexpected cascade size');
  return { depth, trees, codes, leaves, thresholds };
}

/** Confidence for a square window at (row, col) with side size, or null if it is not a face. */
export function runCascade(cascade: Cascade, image: GrayImage, row: number, col: number, size: number): number | null {
  const { depth, trees, codes, leaves, thresholds } = cascade;
  const { pixels, width, height } = image;
  const r = Math.trunc(row) * 256;
  const c = Math.trunc(col) * 256;
  const s = Math.trunc(size);
  if ((r + 128 * s) / 256 >= height || (r - 128 * s) / 256 < 0) return null;
  if ((c + 128 * s) / 256 >= width || (c - 128 * s) / 256 < 0) return null;
  const leafCount = 1 << depth;
  let score = 0;
  // All offsets stay inside the window checked above, so the values are positive and >> 8 equals / 256.
  for (let t = 0, base = 0, leafBase = 0; t < trees; t++, base += 4 * leafCount, leafBase += leafCount) {
    let idx = 1;
    for (let d = 0; d < depth; d++) {
      const k = base + 4 * idx;
      const a = pixels[((r + codes[k] * s) >> 8) * width + ((c + codes[k + 1] * s) >> 8)];
      const b = pixels[((r + codes[k + 2] * s) >> 8) * width + ((c + codes[k + 3] * s) >> 8)];
      idx = 2 * idx + (a <= b ? 1 : 0);
    }
    score += leaves[leafBase + idx - leafCount];
    if (score <= thresholds[t]) return null;
  }
  return score - thresholds[trees - 1];
}

export interface SearchOptions {
  minSize: number;
  maxSize: number;
  /** Window grows by this factor per pass. */
  scaleFactor?: number;
  /** Window moves by this share of its size. */
  strideFactor?: number;
}

/** Slides the cascade over the image at all sizes between minSize and maxSize (raw, not clustered). */
export function findObjects(cascade: Cascade, image: GrayImage, options: SearchOptions): Detection[] {
  const { minSize, maxSize, scaleFactor = 1.1, strideFactor = 0.1 } = options;
  const found: Detection[] = [];
  for (let s = minSize; s <= maxSize; s *= scaleFactor) {
    const step = Math.max(strideFactor * s, 1);
    for (let r = s / 2 + 1; r <= image.height - s / 2 - 1; r += step) {
      for (let c = s / 2 + 1; c <= image.width - s / 2 - 1; c += step) {
        const score = runCascade(cascade, image, r, c, s);
        if (score !== null) found.push({ row: r, col: c, size: s, score });
      }
    }
  }
  return found;
}

/** Overlap of two square windows (intersection over union). */
export function overlap(a: Detection, b: Detection): number {
  const rows = Math.max(0, Math.min(a.row + a.size / 2, b.row + b.size / 2) - Math.max(a.row - a.size / 2, b.row - b.size / 2));
  const cols = Math.max(0, Math.min(a.col + a.size / 2, b.col + b.size / 2) - Math.max(a.col - a.size / 2, b.col - b.size / 2));
  return (rows * cols) / (a.size * a.size + b.size * b.size - rows * cols);
}

/** Merges overlapping detections; the score of a cluster is the sum of its members (as in pico). */
export function clusterDetections(detections: Detection[]): Detection[] {
  const group = new Array<number>(detections.length).fill(0);
  let groups = 0;
  for (let i = 0; i < detections.length; i++) {
    if (group[i]) continue;
    group[i] = ++groups;
    const stack = [i];
    while (stack.length) {
      const k = stack.pop()!;
      for (let j = 0; j < detections.length; j++) {
        if (!group[j] && overlap(detections[k], detections[j]) > 0.3) {
          group[j] = groups;
          stack.push(j);
        }
      }
    }
  }
  const clusters: Detection[] = [];
  for (let g = 1; g <= groups; g++) {
    const members = detections.filter((_, i) => group[i] === g);
    const mean = (pick: (d: Detection) => number) => members.reduce((sum, d) => sum + pick(d), 0) / members.length;
    clusters.push({
      row: mean((d) => d.row),
      col: mean((d) => d.col),
      size: mean((d) => d.size),
      score: members.reduce((sum, d) => sum + d.score, 0),
    });
  }
  return clusters;
}

// ASSUMPTION: the easter egg should only fire for a photo that is mainly a face (a selfie or portrait), not for a
// receipt with a small face in the background. So the face must be at least 20 % of the shorter image side.
// Score threshold measured on 240 px images (07.12.2026): portraits scored 18.8 (tilted 10°) to 58.7, while a
// receipt, a text page, food, a cat and textures gave no detection at all. 15 keeps tilted faces in.
export const FACE_MIN_SHARE = 0.2;
export const FACE_MIN_SCORE = 15;

/** True if the image mainly shows a face. */
export function showsFace(cascade: Cascade, image: GrayImage): boolean {
  const side = Math.min(image.width, image.height);
  const detections = clusterDetections(
    findObjects(cascade, image, { minSize: Math.max(FACE_MIN_SHARE * side, 20), maxSize: side }),
  );
  return detections.some((d) => d.score >= FACE_MIN_SCORE);
}

/** RGBA pixels (as decoded from JPEG) to grayscale. */
export function toGray(rgba: Uint8Array, width: number, height: number): GrayImage {
  const pixels = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    pixels[i] = (2 * rgba[4 * i] + 7 * rgba[4 * i + 1] + rgba[4 * i + 2]) / 10;
  }
  return { pixels, width, height };
}
