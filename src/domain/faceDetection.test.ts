import { FACEFINDER_BASE64 } from '../services/face/facefinderCascade';
import {
  clusterDetections,
  findObjects,
  overlap,
  parseCascade,
  runCascade,
  showsFace,
  toGray,
  type Detection,
  type GrayImage,
} from './faceDetection';

const cascade = parseCascade(new Uint8Array(Buffer.from(FACEFINDER_BASE64, 'base64')));

const image = (width: number, height: number, pixel: (x: number, y: number) => number): GrayImage => {
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) pixels[y * width + x] = pixel(x, y);
  return { pixels, width, height };
};

// Deterministic noise, so the test never flickers.
const noise = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % 256;
  };
};

describe('parseCascade', () => {
  test('reads the facefinder model of pico', () => {
    expect(cascade.depth).toBe(6);
    expect(cascade.trees).toBeGreaterThan(400);
    expect(cascade.thresholds).toHaveLength(cascade.trees);
  });

  test('rejects a file with the wrong size', () => {
    const bytes = new Uint8Array(Buffer.from(FACEFINDER_BASE64, 'base64'));
    expect(() => parseCascade(bytes.subarray(0, bytes.length - 4))).toThrow();
  });
});

describe('runCascade', () => {
  test('returns null for a window that sticks out of the image', () => {
    const flat = image(100, 100, () => 128);
    expect(runCascade(cascade, flat, 10, 50, 60)).toBeNull();
    expect(runCascade(cascade, flat, 50, 95, 60)).toBeNull();
  });
});

describe('showsFace', () => {
  test('a plain grey photo has no face', () => {
    expect(showsFace(cascade, image(240, 320, () => 128))).toBe(false);
  });

  test('noise has no face', () => {
    const next = noise(7);
    expect(showsFace(cascade, image(240, 320, () => next()))).toBe(false);
  });

  test('stripes like the lines of a receipt have no face', () => {
    expect(showsFace(cascade, image(240, 360, (_, y) => (Math.floor(y / 6) % 2 ? 40 : 230)))).toBe(false);
  });

  test('searches only windows of at least a fifth of the shorter side', () => {
    const found = findObjects(cascade, image(240, 320, () => 128), { minSize: 48, maxSize: 240 });
    expect(found.every((d) => d.size >= 48)).toBe(true);
  });
});

describe('clusterDetections', () => {
  const d = (row: number, col: number, size: number, score: number): Detection => ({ row, col, size, score });

  test('overlap is 1 for the same window and 0 for windows apart', () => {
    expect(overlap(d(50, 50, 20, 1), d(50, 50, 20, 1))).toBeCloseTo(1);
    expect(overlap(d(50, 50, 20, 1), d(50, 100, 20, 1))).toBe(0);
  });

  test('merges overlapping windows, averages the position and adds up the score', () => {
    const clusters = clusterDetections([d(50, 50, 20, 2), d(52, 50, 20, 3), d(150, 150, 20, 4)]);
    expect(clusters).toHaveLength(2);
    expect(clusters[0]).toEqual({ row: 51, col: 50, size: 20, score: 5 });
    expect(clusters[1].score).toBe(4);
  });

  test('chains of overlaps end up in one cluster', () => {
    expect(clusterDetections([d(50, 50, 20, 1), d(50, 58, 20, 1), d(50, 66, 20, 1)])).toHaveLength(1);
  });

  test('nothing in, nothing out', () => {
    expect(clusterDetections([])).toEqual([]);
  });
});

describe('toGray', () => {
  test('weights green most, like the eye', () => {
    const rgba = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]);
    const { pixels } = toGray(rgba, 3, 1);
    expect(Array.from(pixels)).toEqual([51, 178, 25]);
  });
});
