# Makes showcase/img/tiles032_{normal,color}.jpg from the ambientCG «Tiles032» 2K-JPG download: adds a rounded
# cushion edge to the normal map and darkens the grout. Needs Python with numpy and Pillow.
# Usage: python3 scripts/showcase-tile-edges.py <unzipped Tiles032 folder> showcase/img 24 10 0.5
#   (edge width and height in pixels of the 2K map, grout brightness factor)
import sys, numpy as np
from PIL import Image
src, out, W, A, G = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])
r = np.asarray(Image.open(f'{src}/Tiles032_2K-JPG_Roughness.jpg').convert('L')) / 255.
c = np.asarray(Image.open(f'{src}/Tiles032_2K-JPG_Color.jpg').convert('RGB')) / 255.
nm = np.asarray(Image.open(f'{src}/Tiles032_2K-JPG_NormalGL.jpg').convert('RGB')) / 255. * 2 - 1
grout = r > 0.5
# distance to the grout (8-neighbour erosion, wraps: the texture is seamless)
dist = np.zeros(r.shape); cur = ~grout
for k in range(int(W) + 2):
    dist += cur
    e = cur.copy()
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            e &= np.roll(np.roll(cur, dy, 0), dx, 1)
    cur = e
t = np.clip(dist / W, 0, 1); h = A * np.sin(t * np.pi / 2)  # height in pixels, rounded shoulder
# smooth a little so the shoulder has no steps
for _ in range(2):
    h = (h + np.roll(h, 1, 0) + np.roll(h, -1, 0) + np.roll(h, 1, 1) + np.roll(h, -1, 1)) / 5
gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; grow = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
p = np.stack([-gx, grow, np.ones_like(h)], -1)  # GL: +y is up the image, rows go down
p /= np.linalg.norm(p, axis=-1, keepdims=True)
n = np.stack([nm[..., 0] + p[..., 0], nm[..., 1] + p[..., 1], nm[..., 2] * p[..., 2]], -1)  # whiteout blend
n /= np.linalg.norm(n, axis=-1, keepdims=True)
gm = np.clip(1 - dist / 2.0, 0, 1)[..., None]  # soft grout mask
c2 = c * (1 - gm * (1 - G))
sz = (1024, 1024)
Image.fromarray(((n * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8)).resize(sz, Image.LANCZOS).save(f'{out}/tiles032_normal.jpg', quality=90)
Image.fromarray((c2 * 255 + 0.5).astype(np.uint8)).resize(sz, Image.LANCZOS).save(f'{out}/tiles032_color.jpg', quality=85)
