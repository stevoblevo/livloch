"""Danger Ranger · concept teaser (issue #90). Drawn, not captured from the game.

  python3 tools/shots/danger_ranger_teaser.py OUT.mp4     (needs cairocffi, numpy, scipy and ffmpeg)

DESIGN: 32 seconds, 1280 by 720, 24 frames a second. Flat cut paper in the Lantern Night colours: the three
threads, the red rain, one small figure who goes up and stays up, a danger sign, the title. Every frame says
"concept teaser" because the Ranger is not in any release (the truth gates in #8). The figure is original: a
flat-brimmed hat, a long coat, a lantern canister on the back with one flame. No likeness of anything else.
The sound is synthesized here: a low drone, a bell line that climbs, rain. Nothing is sampled.
"""
import math
import subprocess as sp
import sys
import tempfile

import cairocffi as cairo
import numpy as np
from scipy.io import wavfile

W, H, FPS, S, LENGTH = 1280, 720, 24, 24000, 32.0
NIGHT, HILL, PAPER, LAMP, RED, MINT = (.05, .06, .11), (.09, .11, .19), (.93, .9, .83), (.96, .76, .4), (.86, .2, .22), (.45, .85, .72)
rng = np.random.default_rng(90)
RAIN = [(rng.uniform(0, W), rng.uniform(0, H), rng.uniform(.6, 1.4)) for _ in range(160)]
LANTERNS = [(rng.uniform(40, W - 40), rng.uniform(430, 640)) for _ in range(26)]


def ease(x):
    x = min(1, max(0, x))
    return x * x * (3 - 2 * x)


def text(c, s, x, y, size, color=PAPER, alpha=1.0, face='Cardo', italic=False, bold=False):
    c.select_font_face(face, cairo.FONT_SLANT_ITALIC if italic else cairo.FONT_SLANT_NORMAL,
                       cairo.FONT_WEIGHT_BOLD if bold else cairo.FONT_WEIGHT_NORMAL)
    c.set_font_size(size)
    w = c.text_extents(s)[4]
    c.move_to(x - w / 2, y)
    c.set_source_rgba(*color, alpha)
    c.show_text(s)
    c.new_path()


def glow(c, x, y, r, color, a):
    g = cairo.RadialGradient(x, y, 0, x, y, r)
    g.add_color_stop_rgba(0, *color, a)
    g.add_color_stop_rgba(1, *color, 0)
    c.set_source(g)
    c.rectangle(x - r, y - r, 2 * r, 2 * r)
    c.fill()


def thread(k, u):
    """A point on one of the three threads: k in -1, 0, 1; u from 0 at the near edge to 1 at the far gate."""
    return 640 + k * 520 * (1 - u) ** 1.4, 700 - 330 * u


def path(t):
    """Where the Ranger is: up off the middle thread, across the sky, and held there."""
    u = ease((t - 12) / 7)
    return 640 + 300 * math.sin(u * 2.2) * u, 600 - 430 * u + 14 * math.sin(t * 2.1) * u


def ranger(c, x, y, s, lit):
    c.save()
    c.translate(x, y)
    c.scale(s, s)
    glow(c, 0, 26, 90, LAMP, .5 * lit)
    c.set_source_rgb(*PAPER)
    c.move_to(-9, -8)                       # the long coat
    c.line_to(9, -8)
    c.line_to(15, 30)
    c.line_to(-15, 30)
    c.close_path()
    c.fill()
    c.arc(0, -15, 7, 0, 7)                  # head
    c.fill()
    c.rectangle(-17, -21, 34, 3.5)          # the flat brim
    c.fill()
    c.rectangle(-7, -29, 14, 9)             # the crown
    c.fill()
    c.set_source_rgb(*MINT)
    c.rectangle(-5, 0, 10, 16)              # the canister on the back
    c.fill()
    c.set_source_rgba(*LAMP, lit)
    c.move_to(-5, 30)                       # one flame
    c.line_to(0, 30 + 26 * lit + 5 * math.sin(x * .3))
    c.line_to(5, 30)
    c.fill()
    c.restore()


def frame(c, t):
    g = cairo.LinearGradient(0, 0, 0, H)
    g.add_color_stop_rgb(0, .03, .035, .08)
    g.add_color_stop_rgb(1, *NIGHT)
    c.set_source(g)
    c.paint()
    wake = ease(t / 4)
    c.set_source_rgb(*HILL)                  # folded hills and the far gate
    for base, amp, ph in ((380, 50, 0), (430, 34, 1.7)):
        c.move_to(0, H)
        for x in range(0, W + 40, 40):
            c.line_to(x, base + amp * abs(((x / 160 + ph) % 2) - 1))
        c.line_to(W, H)
        c.fill()
    for x, y in LANTERNS:
        glow(c, x, y, 26, LAMP, .28 * wake * (.7 + .3 * math.sin(t * 1.3 + x)))
    for k in (-1, 0, 1):                     # the three threads
        c.set_source_rgba(*LAMP, .75 * wake)
        c.set_line_width(2.5)
        c.move_to(*thread(k, 0))
        for i in range(1, 21):
            c.line_to(*thread(k, i / 20))
        c.stroke()
    rain = ease((t - 6) / 4)
    seen = ease((t - 17) / 5)                # the longer he is up, the more it finds him
    if rain > 0:
        rx, ry = path(t)
        c.set_line_width(1.6)
        for x, y, v in RAIN:
            yy = (y + t * 420 * v) % H
            xx = (x - t * 60 * v) % W
            near = math.exp(-(((xx - rx) / 260) ** 2)) * seen
            c.set_source_rgba(*RED, rain * (.28 + .6 * near))
            c.move_to(xx, yy)
            c.line_to(xx - 5, yy + 22 + 22 * near)
            c.stroke()
    if 12 <= t < 27:
        x, y = path(t)
        c.set_source_rgba(*LAMP, .5)
        c.set_line_width(2)
        c.move_to(*path(12))
        for i in range(1, 40):
            c.line_to(*path(12 + (t - 12) * i / 40))
        c.stroke()
        ranger(c, x, y, 1.5, .55 + .45 * math.sin(t * 9) ** 2)
    sign = ease((t - 22) / .5)
    if sign > 0 and t < 27:                  # the last sign
        c.save()
        c.translate(250, 560 - 300 * (1 - sign))
        c.set_source_rgb(*PAPER)
        c.rectangle(-4, 0, 8, 140)
        c.fill()
        c.rotate(math.pi / 4)
        c.set_source_rgb(*RED)
        c.rectangle(-46, -46, 92, 92)
        c.fill()
        c.restore()
        text(c, '!', 250, 560 - 300 * (1 - sign) + 22, 70, PAPER, bold=True)
    for a, b, line in ((1.5, 6, 'Three threads. One stalemate.'), (7, 11.5, 'Somebody has to go up and look.'),
                       (16.5, 21.5, 'The longer you stay up, the more it sees you.')):
        if a <= t < b:
            text(c, line, 640, 120, 44, PAPER, ease((t - a) / .8) * ease((b - t) / .8), italic=True)
    if t >= 27:
        p = ease((t - 27) / 1.2) * ease((LENGTH - t) / 1.0)
        c.set_source_rgba(*NIGHT, .82 * ease((t - 27) / 1.2))
        c.paint()
        text(c, 'DANGER RANGER', 640, 350, 120, PAPER, p, bold=True)
        text(c, 'a Livloch expansion · next season', 640, 420, 34, LAMP, p, italic=True)
    text(c, 'CONCEPT TEASER · DRAWN, NOT CAPTURED FROM THE GAME', 640, 700, 16, PAPER, .7, 'Anonymous Pro')


def sound(path_):
    n = int(LENGTH * S)
    t = np.arange(n) / S
    out = .05 * np.sin(2 * np.pi * 55 * t) * (1 + .3 * np.sin(2 * np.pi * .13 * t)) + .03 * np.sin(2 * np.pi * 82.4 * t)
    rain = rng.normal(0, 1, n) * .012 * np.clip((t - 6) / 4, 0, 1) * (1 + np.clip((t - 17) / 5, 0, 1))
    out += np.convolve(rain, np.ones(6) / 6, 'same')
    notes = [(12 + i * .58, 220 * 2 ** (k / 12)) for i, k in enumerate((0, 3, 7, 10, 12, 15, 19, 22, 24, 27, 31, 34))]
    notes += [(1.5, 220), (7, 261.6), (22, 110), (22.05, 164.8), (27, 146.8), (27.02, 220), (27.04, 293.7), (27.06, 440)]
    for at, f in notes:
        i = int(at * S)
        d = np.arange(min(n - i, 3 * S)) / S
        out[i:i + len(d)] += .09 * (np.sin(2 * np.pi * f * d) + .4 * np.sin(2 * np.pi * f * 2.76 * d) * np.exp(-3 * d)) * np.exp(-1.6 * d)
    out *= np.minimum(1, t / 1.5) * np.minimum(1, (LENGTH - t) / 2)
    wavfile.write(path_, S, (np.clip(out / np.abs(out).max() * .8, -1, 1) * 32767).astype('<i2'))


def main(out):
    surf = cairo.ImageSurface(cairo.FORMAT_RGB24, W, H)
    c = cairo.Context(surf)
    with tempfile.TemporaryDirectory() as d:
        sound(d + '/a.wav')
        enc = sp.Popen(['ffmpeg', '-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr0',
                        '-s', '%dx%d' % (W, H), '-r', str(FPS), '-i', '-', '-i', d + '/a.wav', '-c:v', 'libx264', '-crf', '21',
                        '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', out], stdin=sp.PIPE)
        for n in range(int(LENGTH * FPS)):
            frame(c, n / FPS)
            surf.flush()
            enc.stdin.write(bytes(surf.get_data()))
        enc.stdin.close()
        assert enc.wait() == 0


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'danger-ranger-concept-teaser.mp4')
