#!/usr/bin/env python3
"""Build the three equal, transparent tower cells from the preserved source painting."""
import sys
from pathlib import Path

from PIL import Image


def make_atlas(src, out):
    sheet = Image.open(src)
    if sheet.mode != 'RGBA':
        raise ValueError('Expected a painted sheet with a transparent background.')
    # Shared 14.5-unit plane: silhouette heights align with the 3D guardian,
    # warden and patron. Align the painted feet and leave clear texture gutters.
    heights = (304, 372, 457)
    w, h = 480, 512
    atlas = Image.new('RGBA', (3 * w, h))
    cuts = (0, 650, 1310, sheet.width)  # transparent gutters in the source painting
    for i, height in enumerate(heights):
        cell = sheet.crop((cuts[i], 0, cuts[i + 1], sheet.height))
        alpha = cell.getchannel('A')
        box = alpha.point(lambda x: 255 if x >= 115 else 0).getbbox()
        if box is None or box[0] < 2 or box[2] > cell.width - 2:
            raise ValueError(f'Missing art or no horizontal gutter in source cell {i + 1}.')
        sprite = cell.crop(box)
        width = round(sprite.width * height / sprite.height)
        if width > w - 16:
            raise ValueError(f'Tower {i + 1} is too wide for safe atlas sampling.')
        sprite = sprite.resize((width, height), Image.Resampling.LANCZOS)
        atlas.paste(sprite, (i * w + (w - width) // 2, h - height - 3))
    out = Path(out)
    atlas.save(out, 'WEBP', method=6, quality=90, alpha_quality=100)
    assert Image.open(out).size == (1440, 512)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('Usage: python3 tools/hush-atlas.py SOURCE.webp DEST.webp')
    make_atlas(*sys.argv[1:])
