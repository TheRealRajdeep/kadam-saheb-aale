"""Procedural glazed wall tile. Writes .art/work/signs/tile_*.png"""
import pathlib
import numpy as np
from PIL import Image

OUT = pathlib.Path(__file__).resolve().parents[2] / ".art" / "work" / "signs"
OUT.mkdir(parents=True, exist_ok=True)

# Glazed wall tile, 4 x 4 per repeat (0.6 m)
n = 1024
rng = np.random.default_rng(7)
yy, xx = np.mgrid[0:n, 0:n]
c = n // 4
u, v = (xx % c) / c, (yy % c) / c
edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
grout = np.clip((0.018 - edge) / 0.006, 0, 1)
tone = rng.normal(0, 0.012, (4, 4))[(yy // c), (xx // c)]
small = np.asarray(Image.fromarray((rng.random((24, 24)) * 255).astype("uint8")).resize((n, n), Image.BICUBIC)) / 255
col = np.dstack([0.86 + tone, 0.87 + tone, 0.83 + tone]) - 0.03 * small[..., None]
col = col * (1 - grout[..., None]) + np.array([0.50, 0.47, 0.41]) * grout[..., None]
Image.fromarray((col.clip(0, 1) * 255).astype("uint8")).save(OUT / "tile_color.png")
rough = np.where(grout > 0.3, 0.85, 0.14 + 0.12 * small)
Image.fromarray((np.dstack([np.ones((n, n)), rough, np.zeros((n, n))]) * 255).astype("uint8")).save(OUT / "tile_rough.png")
hgt = np.clip((edge - 0.012) / 0.03, 0, 1) + 0.04 * small
dx, dy = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * 6, (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * 6
nm = np.dstack([-dx, dy, np.ones_like(hgt)])
nm /= np.linalg.norm(nm, axis=2, keepdims=True)
Image.fromarray(((nm * 0.5 + 0.5) * 255).astype("uint8")).save(OUT / "tile_normal.png")
print("tile ok")
