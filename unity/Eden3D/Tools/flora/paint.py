"""Paints Resources/Eden/Textures/flora.png: the small pictures every plant is put together from (N129), sixteen to a sheet, four across.
They are near white, because a plant's own colours come from the catalog: to restyle the plants, repaint this sheet.
    python3 Tools/flora/paint.py
Cells, from the top left: 0 leafy spray, 1 fir bough, 2 narrow leaves, 3 fern or palm frond, 4 grass, 5 open flower, 6 cup, 7 flower spike,
8 umbel, 9 plain, 10 lily pad, 11 ears of corn, 12 blossom, 13 berries, 14 broad leaves, 15 straps."""
import math, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
C, S = 256, 4
R = random.Random(7)

class Cell:
    def __init__(s): s.im = Image.new('RGBA', (C * S, C * S), (0, 0, 0, 0)); s.d = ImageDraw.Draw(s.im)
    def poly(s, pts, v, a=255): s.d.polygon([(x * S, y * S) for x, y in pts], fill=(*shade(v), a))
    def dot(s, x, y, r, v, ry=None): ry = ry or r; s.d.ellipse([(x - r) * S, (y - ry) * S, (x + r) * S, (y + ry) * S], fill=(*shade(v), 255))
    def line(s, x0, y0, x1, y1, w, v): s.d.line([(x0 * S, y0 * S), (x1 * S, y1 * S)], fill=(*shade(v), 255), width=max(1, int(w * S)))
    def leaf(s, x, y, a, L, w, v, rib=True):
        """A leaf from (x, y) pointing at angle a (0 right, 90 up), lit on its left half."""
        ca, sa = math.cos(math.radians(a)), -math.sin(math.radians(a)); n = 12
        def side(k): return [(x + ca * L * t - sa * k * w * math.sin(math.pi * t ** .8), y + sa * L * t + ca * k * w * math.sin(math.pi * t ** .8)) for t in [i / n for i in range(n + 1)]]
        a1, a2 = side(1), side(-1)
        s.poly(a1 + a2[::-1], v * .9); mid = [(x + ca * L * t, y + sa * L * t) for t in (1, .5, 0)]; s.poly(a2 + mid, min(1, v * 1.08))
        if rib: s.line(x, y, x + ca * L * .85, y + sa * L * .85, max(.7, w * .09), v * .74)

def shade(v): v = max(0, min(1, v)); return (int(255 * min(1, v * 1.0)), int(255 * v), int(255 * v * .97))
cells = [Cell() for _ in range(16)]
# 0: a rounded spray of broad leaves, dark at the back
c = cells[0]
for ring, (n, r0, L, v) in enumerate([(15, 74, 46, .6), (13, 52, 46, .74), (10, 30, 44, .86), (7, 8, 40, .97)]):
    for i in range(n):
        a = i / n * 360 + R.uniform(-12, 12) + ring * 17; q = math.radians(a)
        c.leaf(128 + math.cos(q) * r0, 128 - math.sin(q) * r0, a + R.uniform(-28, 28), L * R.uniform(.85, 1.1), 15, v * R.uniform(.93, 1.05))
# 1: a fir bough: a stalk with needles both ways, drooping sprays beside it
c = cells[1]
def bough(x, y, a, L, v):
    ca, sa = math.cos(math.radians(a)), -math.sin(math.radians(a)); c.line(x, y, x + ca * L, y + sa * L, 3, .45)
    for i in range(int(L / 3.2)):
        t = i / (L / 3.2)
        for s in (-1, 1): c.leaf(x + ca * L * t, y + sa * L * t, a + s * R.uniform(38, 58), 20 * (1.1 - t * .55), 2.6, v * R.uniform(.85, 1.1), False)
for a, L, v in ((168, 70, .6), (12, 70, .6)): bough(128, 215, a - (a - 90) * .1, L, v)
for y, L, v in ((200, 100, .66), (160, 92, .74), (118, 74, .84), (78, 48, .92)):
    for s in (-1, 1): bough(128, y, 90 + s * 58, L, v)
bough(128, 246, 90, 226, .98)
# 2: narrow leaves on thin twigs
c = cells[2]
for k in range(9):
    a = 90 + (k - 4) * 21; q = math.radians(a); L = 96 if k % 2 else 86; c.line(128, 226, 128 + math.cos(q) * L, 226 - math.sin(q) * L * 1.7, 2, .5)
    for i in range(11):
        t = .15 + i * .085; X, Y = 128 + math.cos(q) * L * t, 226 - math.sin(q) * L * 1.7 * t
        for s in (-1, 1): c.leaf(X, Y, a + s * R.uniform(25, 50), 31, 5, (.66 + .32 * t) * R.uniform(.92, 1.06), False)
# 3: one long frond, its leaflets paired
c = cells[3]
c.line(128, 250, 128, 12, 3.5, .6)
for i in range(30):
    t = i / 30; y = 244 - t * 230; L = 104 * math.sin(math.pi * min(1, .16 + t * .86)) ** .8 + 6
    for s in (-1, 1): c.leaf(128, y, 90 + s * (66 - t * 22), L, 6.5, (.7 + .28 * t) * R.uniform(.94, 1.04), False)
# 4: grass
def blades(c, n, w, spread, lo, hi, v0=.62, top=20):
    for i in range(n):
        x = 128 + R.uniform(-1, 1) * spread * .55; X = x + (x - 128) * R.uniform(.3, .9) + R.uniform(-14, 14); h = R.uniform(lo, hi); y = 252 - h * (252 - top); v = v0 + (1 - v0) * i / n
        q = [(x - w / 2, 252), (x - w / 3 + (X - x) * .3, 252 - (252 - y) * .55), (X, y), (x + w / 3 + (X - x) * .34, 252 - (252 - y) * .53), (x + w / 2, 252)]
        c.poly([(max(6, min(250, a)), b) for a, b in q], v * R.uniform(.93, 1.05))
blades(cells[4], 44, 11, 96, .45, 1)
# 5: an open flower from above, petals round a deeper eye
c = cells[5]
for k in range(12): c.leaf(128, 128, k * 30 + (k % 2) * 4, 112, 22, .84 if k % 2 else 1)
c.dot(128, 128, 30, .62); c.dot(122, 121, 22, .74)
# 6: a cup from the side
c = cells[6]
for x, a, v in ((70, 104, .74), (186, 76, .7), (100, 96, .84), (156, 84, .82), (128, 90, 1)): c.leaf(128 + (x - 128) * .45, 240, a + (90 - a) * -.8, 200, 38, v, False)
# 7: a spike of small flowers
c = cells[7]
c.line(128, 254, 128, 14, 5, .5)
for i in range(11):
    t = i / 11; y = 226 - t * 206; w = 40 * (1 - t) ** .75 + 9; e = w * .36 + 3
    for s, v in ((-1, .82), (1, .74), (-.45, .96), (.5, .9)):
        X, Y = 128 + s * w, y + abs(s) * 9 + (5 if s > 0 else -3); c.line(128, y - 4, X, Y, 2, .5); c.dot(X, Y, e, v, e * .92); c.dot(X, Y + e * .55, e * .5, .52, e * .28)
# 8: an umbel: many small heads on spokes
c = cells[8]
for k in range(13): x = 24 + k * 17.3; y = 96 - 52 * math.sin(math.pi * (k + .5) / 13); c.line(128, 250, x, y, 2.4, .42)
for k in range(110):
    a = R.uniform(0, math.pi); r = math.sqrt(R.random()) * 1; x = 128 + math.cos(a) * 112 * r; y = 104 - math.sin(a) * 74 * r + R.uniform(-6, 12); c.dot(x, y, R.uniform(6, 10), .74 + .26 * (1 - y / 120) + R.uniform(-.05, .08))
# 9: plain
cells[9].d.rectangle([0, 0, C * S, C * S], fill=(236, 236, 230, 255))
# 10: a lily pad, notched
c = cells[10]; c.dot(128, 128, 116, .8); c.dot(124, 122, 104, .92)
for k in range(14): q = math.radians(k * 25.7 + 9); c.line(128, 128, 128 + math.cos(q) * 104, 128 + math.sin(q) * 104, 1.6, .76)
c.d.polygon([(128 * S, 128 * S), (260 * S, 98 * S), (260 * S, 146 * S)], fill=(0, 0, 0, 0))
# 11: ears of corn on their stalks
c = cells[11]; blades(c, 16, 6, 100, .4, .7, .55)
for k in range(11):
    x = 28 + k * 20 + R.uniform(-5, 5); y = R.uniform(64, 92); X = x + R.uniform(-12, 12); c.line(x, 252, X, y, 3.2, .68)
    for i in range(6):
        for s in (-1, 1): c.leaf(X + s * 2, y - i * 9 + 6, 90 - s * 26, 19, 5, .84 + .025 * i, False)
    for s in (-1, 0, 1): c.line(X, y - 48, X + s * 9, y - 62 - (1 - abs(s)) * 6, 1.4, .95)
# 12: blossom on a twig, 13: berries
c = cells[12]
for k in range(34):
    a = R.uniform(0, 6.283); r = math.sqrt(R.random()) * 96; x, y = 128 + math.cos(a) * r, 128 + math.sin(a) * r; v = R.uniform(.82, 1)
    for i in range(5): q = i * 1.2566 + a; c.dot(x + math.cos(q) * 10, y + math.sin(q) * 10, 9, v * (.92 if i % 2 else 1))
    c.dot(x, y, 4, .6)
c = cells[13]
for k in range(16):
    a = R.uniform(0, 6.283); r = math.sqrt(R.random()) * 92; x, y = 128 + math.cos(a) * r, 128 + math.sin(a) * r; c.dot(x, y, 16, .72); c.dot(x - 2, y - 2, 13, .9); c.dot(x - 5, y - 6, 4, 1)
# 14: broad leaves from one root, 15: straps
c = cells[14]
for a, L, v in ((158, 118, .64), (22, 118, .64), (134, 158, .74), (46, 158, .74), (110, 196, .86), (72, 200, .9), (91, 232, 1)): c.leaf(128, 250, a, L, 36, v)
blades(cells[15], 15, 22, 74, .5, 1, .66)

sheet = Image.new('RGBA', (C * 4, C * 4))
for i, c in enumerate(cells):
    im = c.im.resize((C, C), Image.LANCZOS)
    if i != 9: m = np.array(im); m[:3, :, 3] = m[:, :3, 3] = m[:, -3:, 3] = 0; im = Image.fromarray(m)
    # colour runs out past the edges, so nothing dark creeps in from far away
    a = np.array(im).astype(float); rgb, al = a[..., :3], a[..., 3:] / 255; k = 3
    fill = rgb * al; w = al.copy(); mean = fill.sum((0, 1)) / max(1, w.sum())
    for k in (2, 5, 12): b = np.array(Image.fromarray((np.clip(fill, 0, 255)).astype('uint8')).filter(ImageFilter.GaussianBlur(k))).astype(float); bw = np.array(Image.fromarray((w[..., 0] * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(k))).astype(float)[..., None] / 255; need = w < .02; fill = np.where(need & (bw > .01), b / np.maximum(bw, .01), fill); w = np.where(need & (bw > .01), 1, w)
    out = np.where(w > .02, fill / np.where(al > .02, np.maximum(al, .02), 1), mean)
    sheet.paste(Image.fromarray(np.concatenate([np.clip(out, 0, 255), a[..., 3:]], 2).astype('uint8')), ((i % 4) * C, (i // 4) * C))
to = os.path.join(os.path.dirname(__file__), '../../Assets/Eden/Resources/Eden/Textures/flora.png')
sheet.save(to, optimize=True); print(os.path.getsize(to) // 1024, 'KB')
