#!/usr/bin/env python3
"""Deepen the Hush trooper cutout after tools/sheet.py has cut it.

Usage: python3 tools/hush-tone.py art/flats/hush.png

The sheet (docs/sheets/hush-sheet.png) is painted in a mid blue that, from behind and at a
distance, reads as one of the valley's snow pines. The built Hush are near-black violet with
only their torn edges and eyes pale. This pushes the picture the same way: the body goes to
deep indigo, the pale edges and the eyes keep their light. The sheet itself is not changed.
"""
import sys
import numpy as np
from PIL import Image
p = sys.argv[1]; im = Image.open(p).convert('RGBA'); a = np.asarray(im).astype(float); rgb = a[..., :3] / 255
lum = rgb @ np.array([.2126, .7152, .0722])
keep = np.clip((lum - .42) / .22, 0, 1)[..., None]          # how much of its own light a pixel keeps: the pale torn edges and the eyes
dark = rgb ** 1.25 * np.array([.50, .46, .66])                # the body: deeper, and a little more violet than blue
out = dark * (1 - keep) + rgb * keep
a[..., :3] = np.clip(out, 0, 1) * 255
Image.fromarray(a.astype(np.uint8), 'RGBA').quantize(colors=255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(p, optimize=True)
print(p, 'toned')
