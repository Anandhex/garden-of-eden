"""Paints Resources/Eden/Textures/flora.png: the small pictures every plant is put together from (N129), sixteen to a sheet, four across.
They are near white, because a plant's own colours come from the catalog: to restyle the plants, repaint this sheet. flora_n.jpg beside it says which way
each leaf faces. (pip install numpy scipy pillow)
    python3 Tools/flora/paint.py
Cells, from the top left: 0 leafy spray, 1 fir bough, 2 narrow leaves, 3 fern or palm frond, 4 grass, 5 open flower, 6 cup, 7 flower spike,
8 umbel, 9 plain, 10 lily pad, 11 ears of corn, 12 blossom, 13 berries, 14 broad leaves, 15 straps."""
import math, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
C, S, OUT = 256, 4, 512   # drawn in units of 256, four points to each, and kept at 512
R = random.Random(7)

class Cell:
    """A small picture and, beside it, which way each part of it faces, so that every leaf takes the light in its own way."""
    def __init__(s): s.im = Image.new('RGBA', (C * S, C * S), (0, 0, 0, 0)); s.d = ImageDraw.Draw(s.im); s.nm = Image.new('RGB', (C * S, C * S), (128, 128, 255)); s.e = ImageDraw.Draw(s.nm); s.face = (0, 0)
    def way(s, x=0, y=0): m = math.sqrt(1 + x * x + y * y); return tuple(int(127.5 + 127.5 * q / m) for q in (x, y, 1))
    def poly(s, pts, v, a=255, n=None, hue=None): p = [(x * S, y * S) for x, y in pts]; s.d.polygon(p, fill=(*shade(v, hue), a)); s.e.polygon(p, fill=s.way(*(n or s.face)))
    def dot(s, x, y, r, v, ry=None): ry = ry or r; q = [(x - r) * S, (y - ry) * S, (x + r) * S, (y + ry) * S]; s.d.ellipse(q, fill=(*shade(v), 255)); s.e.ellipse(q, fill=s.way())
    def line(s, x0, y0, x1, y1, w, v, hue=None): s.d.line([(x0 * S, y0 * S), (x1 * S, y1 * S)], fill=(*shade(v, hue), 255), width=max(1, int(w * S)))
    def leaf(s, x, y, a, L, w, v, rib=True, tilt=.45, hue=None, wavy=0):
        """A leaf from (x, y) pointing at angle a (0 right, 90 up): two halves that face apart, a rib and veins, a paler edge."""
        ca, sa = math.cos(math.radians(a)), -math.sin(math.radians(a)); n = 14; tx, ty = R.uniform(-tilt, tilt), R.uniform(-tilt, tilt); hue = hue or leafy(); k0 = R.uniform(-.12, .12)
        def at(t, k): b = k0 * math.sin(math.pi * t) * L; q = k * w * math.sin(math.pi * t ** .72) ** .85 * (1 + wavy * math.sin(t * 34)) + b; return (x + ca * L * t - sa * q, y + sa * L * t + ca * q)
        mid = [at(i / n, 0) for i in range(n, -1, -1)]
        for k, u in ((1, .92), (-1, 1.06)):
            s.poly([at(i / n, k) for i in range(n + 1)] + mid, v * u, n=(tx - sa * k * .38, -(ty + ca * k * .38)), hue=hue)
            if rib and w > 4:
                for i in range(2, 6): p, q = at(i / 7, 0), at(i / 7 + .13, k * .8); s.line(*p, *q, max(.3, w * .035), v * u * .86, hue)
        if rib: p, q = at(0, 0), at(.9, 0); s.line(*p, *at(.45, 0), max(.5, w * .07), v * 1.16, hue); s.line(*at(.45, 0), *q, max(.4, w * .05), v * 1.12, hue)

def shade(v, hue=None): v = max(0, min(1, v)); h = hue or (1, 1, .97); return tuple(int(255 * min(1, v * q)) for q in h)
def leafy():
    """No two leaves are quite one green: some are yellower, some bluer, a few have begun to brown."""
    u = R.random()
    return (1.08, .88, .76) if u < .03 else (1.07 + R.uniform(-.04, .05), 1.0, .86) if u < .30 else (.94, .98, 1.0) if u < .45 else (1 + R.uniform(-.04, .04), 1., .95)
cells = [Cell() for _ in range(16)]
# 0: a leafy branch: twigs that fork, small leaves both ways along them, sky between
c = cells[0]
def twig(c, x, y, a, L, v, size, wide=.40, bend=0, wavy=.05, step=.55):
    """A twig with its leaves; returns where it went."""
    n = int(L / (size * step)); path = [(x, y, a)]
    for i in range(n): a += bend + R.uniform(-6, 6); q = math.radians(a); X, Y = x + math.cos(q) * L / n, y - math.sin(q) * L / n; c.line(x, y, X, Y, 1.7 * (1 - i / n) + .6, .34, (1.1, .9, .7)); x, y = X, Y; path.append((x, y, a))
    for i, (X, Y, A) in enumerate(path):
        t = i / max(1, n)
        for k in (-1, 1): c.leaf(X, Y, A + k * R.uniform(32, 68), size * R.uniform(.78, 1.15) * (1 - .25 * t), size * wide * R.uniform(.42, .56), v * R.uniform(.86, 1.08), wavy=wavy)
    c.leaf(x, y, a + R.uniform(-10, 10), size, size * wide * .5, v * 1.05, wavy=wavy); return path
for v, k, size in ((.58, 5, 21), (.76, 6, 20), (.95, 5, 19)):
    for i in range(k):
        a = (i + R.uniform(-.25, .25)) / k * 360 + v * 50; q = math.radians(a); r = R.uniform(4, 22); L = R.uniform(74, 96) - r
        p = twig(c, 128 + math.cos(q) * r, 128 - math.sin(q) * r, a, L, v, size, bend=R.uniform(-2.5, 2.5))
        if v > .7: X, Y, A = p[len(p) // 2]; twig(c, X, Y, A + R.choice((-46, 46)), L * .5, v * .96, size * .92)
# 1: a fir bough: a stalk with needles both ways, drooping sprays beside it
c = cells[1]
def bough(x, y, a, L, v):
    ca, sa = math.cos(math.radians(a)), -math.sin(math.radians(a)); c.line(x, y, x + ca * L, y + sa * L, 3, .45)
    for i in range(int(L / 1.9)):
        t = i / (L / 1.9)
        for s in (-1, 1): c.leaf(x + ca * L * t, y + sa * L * t, a + s * R.uniform(34, 62), 17 * (1.1 - t * .5) * R.uniform(.8, 1.1), 1.25, v * R.uniform(.72, 1.12), False, hue=R.choice(((1, 1, .95), (.92, 1, 1.05), (1.08, 1, .85))))
for a, L, v in ((168, 70, .6), (12, 70, .6)): bough(128, 215, a - (a - 90) * .1, L, v)
for y, L, v in ((200, 100, .66), (160, 92, .74), (118, 74, .84), (78, 48, .92)):
    for s in (-1, 1): bough(128, y, 90 + s * 58, L, v)
bough(128, 246, 90, 226, .98)
# 2: narrow leaves on thin twigs
c = cells[2]
for k in range(13):
    a = 90 + (k - 6) * 11.5 + R.uniform(-5, 5); twig(c, 128 + (k - 6) * 3, 236, a, R.uniform(130, 200) * (1 - abs(k - 6) * .055), .62 + .36 * ((k * 5) % 13) / 13, 25, .24, bend=(6 - k) * -.5, wavy=0, step=.42)
# 3: one long frond, its leaflets paired
c = cells[3]
c.line(128, 250, 128, 12, 3.5, .6)
for i in range(44):
    t = i / 44; y = 244 - t * 230; L = 104 * math.sin(math.pi * min(1, .16 + t * .86)) ** .8 + 6
    for s in (-1, 1): c.leaf(128, y, 90 + s * (66 - t * 22 + R.uniform(-3, 3)), L * R.uniform(.9, 1.05), 3.6, (.66 + .30 * t) * R.uniform(.84, 1.08), L > 40, wavy=.22)
# 4: grass
def blades(c, n, w, spread, lo, hi, v0=.62, top=20):
    for i in range(n):
        x = 128 + R.uniform(-1, 1) * spread * .55; X = x + (x - 128) * R.uniform(.3, .9) + R.uniform(-22, 22); h = R.uniform(lo, hi); y = 252 - h * (252 - top); v = (v0 + (1 - v0) * i / n) * R.uniform(.84, 1.08); hue = leafy(); f = R.uniform(-.5, .5); k = 9; L, M, Q = [], [], []
        for j in range(k + 1):
            t = j / k; bx = x + (X - x) * t ** 1.9; by = 252 - (252 - y) * (t - .10 * t * t * R.uniform(.9, 1.1)) / .9; e = w * .5 * (1 - t ** 2.2) * (.75 + .5 * min(1, t * 3)); L.append((max(6, min(250, bx - e)), by)); M.append((max(6, min(250, bx)), by)); Q.append((max(6, min(250, bx + e)), by))
        c.poly(L + M[::-1], v * .92, n=(f - .4, .1), hue=hue); c.poly(M + Q[::-1], v * 1.05, n=(f + .4, .1), hue=hue)
blades(cells[4], 74, 5.2, 104, .35, 1)
# 5: an open flower from above, petals round a deeper eye
c = cells[5]
for k in range(12): c.leaf(128, 128, k * 30 + (k % 2) * 4, 112, 22, .84 if k % 2 else 1, hue=(1, 1, 1), tilt=.25)
c.dot(128, 128, 30, .62); c.dot(122, 121, 22, .74)
# 6: a cup from the side
c = cells[6]
for x, a, v in ((70, 104, .74), (186, 76, .7), (100, 96, .84), (156, 84, .82), (128, 90, 1)): c.leaf(128 + (x - 128) * .45, 240, a + (90 - a) * -.8, 200, 38, v, False, hue=(1, 1, 1), tilt=.2)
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
c = cells[11]; blades(c, 30, 3.6, 104, .4, .7, .55)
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
for a, L, v in ((158, 118, .64), (22, 118, .64), (134, 158, .74), (46, 158, .74), (110, 196, .86), (72, 200, .9), (91, 232, 1)): c.leaf(128, 250, a, L, 34, v, wavy=.05, tilt=.3)
blades(cells[15], 22, 15, 80, .5, 1, .60)

sheet, face = Image.new('RGBA', (OUT * 4, OUT * 4)), Image.new('RGB', (OUT * 4, OUT * 4))
from scipy import ndimage as N
for i, c in enumerate(cells):
    im, nm = np.array(c.im.resize((OUT, OUT), Image.LANCZOS)), np.array(c.nm.resize((OUT, OUT), Image.LANCZOS))
    if i != 9: im[:6, :, 3] = im[:, :6, 3] = im[:, -6:, 3] = 0
    # colour runs out past the edges, so nothing dark creeps in from far away
    seen = im[..., 3] > 140; near = N.distance_transform_edt(~seen, return_distances=False, return_indices=True)
    for a in (im[..., :3], nm): a[:] = a[near[0], near[1]]
    at = ((i % 4) * OUT, (i // 4) * OUT); sheet.paste(Image.fromarray(im), at); face.paste(Image.fromarray(nm), at)
to = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../Assets/Eden/Resources/Eden/Textures/flora')
sheet.save(to + '.png', optimize=True); face.save(to + '_n.jpg', quality=90); print(os.path.getsize(to + '.png') // 1024, os.path.getsize(to + '_n.jpg') // 1024, 'KB')
