"""Makes the world's rock, marble and ivy from nothing but formulas: every shape is a signed distance field (how far a point is from the
surface), turned into triangles and thinned. Writes Resources/Eden/Models/world.bytes and the rock, marble and noise pictures.
    pip install numpy scipy scikit-image fast-simplification pillow
    python3 Tools/world/make.py [names...]        (names: only these shapes, into /tmp/world.obj, to look at)
A shape is x right, y up, z towards you (as Unity has it, facing +z), in metres."""
import gzip, json, math, os, struct, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from skimage.measure import marching_cubes
import fast_simplification

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../Assets/Eden/Resources/Eden/')
F = np.float32

# ---- the pieces a distance field is put together from ----
def length(*a): return np.sqrt(sum(x * x for x in a))
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def box(x, y, z, a, b, c, r=0.): X, Y, Z = np.abs(x) - a + r, np.abs(y) - b + r, np.abs(z) - c + r; return length(np.maximum(X, 0), np.maximum(Y, 0), np.maximum(Z, 0)) + np.minimum(np.maximum(X, np.maximum(Y, Z)), 0) - r
def ball(x, y, z, r): return length(x, y, z) - r
def egg(x, y, z, a, b, c): k = length(x / a, y / b, z / c); g = length(x / a**2, y / b**2, z / c**2) + 1e-6; return k * (k - 1) / g
def rod(x, y, z, r, lo, hi, e=.02): d = length(x, z) - r; h = np.abs(y - (lo + hi) / 2) - (hi - lo) / 2; return np.minimum(np.maximum(d + e, h + e), 0) + length(np.maximum(d + e, 0), np.maximum(h + e, 0)) - e
def limb(x, y, z, a, b, ra, rb):
    """A limb from a to b, thicker at one end."""
    a, b = np.array(a, F), np.array(b, F); d = b - a; t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d @ d), 0, 1)
    return length(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - (ra + (rb - ra) * t)
def ring(x, y, z, R, r): return length(length(x, z) - R, y) - r
def turn(x, z, a): c, s = math.cos(a), math.sin(a); return x * c - z * s, x * s + z * c

def noise3(seed, x, y, z, cell):
    """Smooth noise from -1 to 1, features about `cell` metres."""
    g = np.random.default_rng(seed).uniform(-1, 1, (24, 24, 24)).astype(F)
    return map_coordinates(g, [np.mod(x / cell + 7.3, 24), np.mod(y / cell + 3.1, 24), np.mod(z / cell + 9.7, 24)], order=1, mode='grid-wrap')

def chunk(R, x, y, z, c, s, n=13, k=.05):
    """A lump of rock as a chisel leaves it: flat faces cut round a middle, each a little different."""
    X, Y, Z = (x - c[0]) / s[0], (y - c[1]) / s[1], (z - c[2]) / s[2]; d = np.full(x.shape, -9, F)
    for i in range(n):
        v = R.normal(size=3) * (1, .8, 1); v /= np.linalg.norm(v); d = smax(d, X * v[0] + Y * v[1] + Z * v[2] - R.uniform(.66, .95), k)
    for v in ((0, 1, .05), (0, -1, 0)): d = smax(d, X * v[0] + Y * v[1] + Z * v[2] - R.uniform(.7, .9), k)
    return d * min(s)

# ---- rock ----
def rock(R, seed, x, y, z, d, beds=.75):
    """Weather a lump: broad dents, beds that stand out in turn, cracks and grain."""
    lay = y + noise3(seed + 1, x, y, z, 3.1) * .35 + x * .06
    d = d + noise3(seed + 2, x, y, z, 1.5) * .16 + np.sin(lay / beds * 2 * np.pi) * .05 + np.abs(((lay / beds * 1.7) % 1) - .5) * .06
    crack = np.abs(noise3(seed + 3, x, y * .45, z, 1.3)); d = d + np.maximum(0, .07 - crack) * 1.9
    return d + noise3(seed + 4, x, y, z, .42) * .045 + noise3(seed + 5, x, y, z, .17) * .014

def cliff(seed, w=5.2, h=4., tiers=3):
    """A stretch of rock face, two ledges high: x along it, its foot at y=0, leaning back (towards -z) as it climbs."""
    def f(x, y, z):
        R = np.random.default_rng(seed); d = np.full(x.shape, 9, F)
        for t in range(tiers):
            y0 = h * (t + .5) / tiers; n = 4 if t < tiers - 1 else 3
            for i in range(n):
                cx = (i + .5 - n / 2) * 2 * w / n * .86 + R.uniform(-.5, .5); s = (R.uniform(1.25, 1.75) * w / n * .92, h / tiers * R.uniform(.78, 1.15), R.uniform(1.0, 1.7))
                d = smin(d, chunk(R, x, y, z, (cx, y0 + R.uniform(-.25, .35), -.35 - t * .62 + R.uniform(-.35, .4)), s), .10)
        for i in range(4):   # what has fallen lies at the foot
            r = R.uniform(.35, .8); d = smin(d, chunk(R, x, y, z, (R.uniform(-w, w) * .85, r * .35, R.uniform(.9, 1.9)), (r * 1.2, r, r), 9), .05)
        return rock(R, seed * 10, x, y, z, d)
    return f, ((-w - 1.6, -1.2, -3.6), (w + 1.6, h + 1.6, 2.9))

def stack(seed):
    """A tall stone standing by itself."""
    def f(x, y, z):
        R = np.random.default_rng(seed); d = np.full(x.shape, 9, F); X = 0; Z = 0
        for t, (r, y0) in enumerate(((1.7, .7), (1.35, 2.2), (1.1, 3.7), (.8, 5.0))): d = smin(d, chunk(R, x, y, z, (X, y0, Z), (r, 1.25, r * .9)), .12); X += R.uniform(-.3, .3); Z += R.uniform(-.25, .25)
        return rock(R, seed * 10, x, y, z, d)
    return f, ((-2.6, -1, -2.6), (2.6, 7, 2.6))

def boulder(seed, n):
    def f(x, y, z):
        R = np.random.default_rng(seed); d = chunk(R, x, y, z, (0, .42, 0), (1, .78, .86), 15)
        for i in range(n): r = R.uniform(.3, .55); a = R.uniform(0, 6.28); d = smin(d, chunk(R, x, y, z, (math.cos(a) * 1.0, r * .5, math.sin(a) * .9), (r, r * .85, r), 9), .06)
        return rock(R, seed * 10, x, y, z, d, .5) + .02
    return f, ((-1.9, -.6, -1.9), (1.9, 1.7, 1.9))

# ---- marble ----
def column(h=4.6, r=.36, plain=False):
    def f(x, y, z):
        a = np.arctan2(z, x); q = length(x, z); lo, hi = .62, h - .62; t = np.clip((y - lo) / (hi - lo), 0, 1)
        R = r * (1 - .16 * t ** 1.7 + .02 * np.sin(t * np.pi))   # it thins upwards and swells a little on the way, as the old ones do
        flute = 0 if plain else (np.abs(np.sin(a * 9)) ** .7) * .034 * np.clip((y - lo) * 6, 0, 1) * np.clip((hi - y) * 6, 0, 1)
        d = np.maximum((q - R + .02) + (.034 - flute if not plain else 0) - .014, np.maximum(lo - .1 - y, y - hi - .1))
        d = np.minimum(d, box(x, y - .11, z, r * 1.5, .11, r * 1.5, .025)); d = np.minimum(d, ring(x, y - .30, z, r * 1.12, .10)); d = np.minimum(d, rod(x, y, z, r * 1.1, .28, .5)); d = smin(d, ring(x, y - .51, z, r * 1.02, .065), .02)
        d = np.minimum(d, ring(x, y - hi + .03, z, r * .88, .04))   # the neck, a swelling cushion, scrolls at the corners and a slab over all
        e = np.clip((y - hi) / .34, 0, 1); d = smin(d, np.maximum(q - r * (.86 + .62 * e ** 1.6), np.abs(y - hi - .17) - .17), .03)
        for sx in (-1, 1):
            for sz in (-1, 1):
                X, Z = x - sx * r * 1.22, z - sz * r * 1.22; k = (X * sx + Z * sz) * .7071; s = (X * sz * sx - Z) * .7071; v = length(k, y - hi - .24); d = smin(d, np.maximum(v - .13 + .03 * np.sin(np.arctan2(y - hi - .24, k) * 1 + v * 60), np.abs(s) - .09), .03)
        return np.minimum(d, box(x, y - h + .1, z, r * 1.62, .10, r * 1.62, .025))
    s = r * 1.8; return f, ((-s, -.05, -s), (s, h + .05, s))

def folds(a, y, n, k, seed): R = np.random.default_rng(seed); p = R.uniform(0, 6.28, 3); return (np.sin(a * n + p[0] + np.sin(y * 2.3 + p[1]) * .7) * .6 + np.sin(a * (n * 1.7) + p[2] + y * 1.1) * .4) * k

def figure(seed, kind):
    """A person in stone a little over life size, on their feet at y=0, robed: 'jug' pours water, 'elder' leans on a staff, 'reader' holds a book, 'crown' holds out a hand."""
    def f(x, y, z):
        w = kind == 'jug'; H = 2.05; sway = .05 * np.sin(y * 1.7 + seed); X = x - sway; a = np.arctan2(z, X)
        # the robe: wide at the hem, in at the waist, out at the chest
        t = np.clip(y / 1.62, 0, 1); rx = np.interp(t, [0, .1, .35, .62, .72, .88, 1], [.40, .38, .31, .215 if w else .25, .235 if w else .27, .27 if w else .32, .13]); rz = rx * np.interp(t, [0, .5, .8, 1], [.9, .74, .64, .8])
        q = length(X / rx, z / rz); d = (q - 1) * np.minimum(rx, rz) * .8; d = d + folds(a, y, 9, .026, seed) * np.interp(t, [0, .5, .66, 1], [1.25, .8, .35, .3])
        d = smax(d, y - 1.60, .10); d = smax(d, -y, .02)
        # a cloak over one shoulder, falling behind
        cl = np.abs(length(X / (rx + .055), (z + .05) / (rz + .07)) - 1) * rx * .8 - .022 + folds(a, y, 7, .018, seed + 5); cl = np.maximum(cl, z - .03 + X * .35 - .1 * np.sin(y * 2)); d = smin(d, np.maximum(cl, np.maximum(y - 1.55, .06 - y)), .03)
        belt = np.abs(length(X / (rx + .012), z / (rz + .012)) - 1) * rx - .02; d = smin(d, np.maximum(belt, np.abs(y - 1.03) - .035), .012)
        # neck and head, turned a little
        d = smin(d, limb(X, y, z, (0, 1.52, -.01), (.01, 1.74, .015), .092, .080), .06); hx, hz = turn(X - .012, z - .03, .28 if seed % 2 else -.3); hy = y - 1.865; hx, hy, hz = hx / 1.24, hy / 1.24, hz / 1.24
        head = egg(hx, hy, hz, .098, .135, .118); head = smin(head, egg(hx, hy + .075, hz - .035, .062, .065, .07), .04)
        head = smin(head, egg(hx, hy + .010, hz - .118, .016, .036, .026), .014); head = smin(head, egg(hx, hy - .035, hz - .095, .062, .014, .022), .02)   # nose, brow
        for s in (-1, 1): head = smax(head, -egg(hx - s * .037, hy - .012, hz - .122, .020, .010, .014), .016); head = smin(head, ball(hx - s * .036, hy - .012, hz - .093, .0175), .006); head = smin(head, egg(hx - s * .1, hy + .005, hz + .005, .012, .032, .02), .01)
        head = smin(head, egg(hx, hy + .062, hz - .107, .026, .007, .012), .008); d = smin(d, head * 1.24, .02)
        ha = np.arctan2(hz, hx); hair = egg(hx, hy - .030, hz + .026, .124, .142, .134) + np.sin(ha * 14 + hy * 26) * .006; hair = np.maximum(hair, hz - .075 + np.maximum(0, -(hy - .03)) * 1.9); d = np.minimum(d, hair * 1.24)
        if w: d = smin(d, egg(hx, hy - .02, hz + .15, .062, .06, .062) + np.sin(ha * 20) * .003, .02)
        if kind in ('elder', 'crown'): b = egg(hx, hy + .125, hz - .080, .074, .105, .055) + np.sin(hx * 130 + hy * 25) * .006; d = smin(d, b * 1.24, .015)
        if kind == 'crown': d = np.minimum(d, np.maximum(np.abs(length(hx, hz + .012) - .118) - .009, np.abs(hy - .085) - .028 - .022 * np.abs(np.sin(ha * 4))) * 1.24)
        def arm(s, elbow, hand, wide=.075):
            nonlocal d
            A = (s * .235, 1.46, 0); sl = limb(X, y, z, A, elbow, wide * 1.15, wide * 1.1); sl = smin(sl, limb(X, y, z, elbow, [e + (g - e) * .7 for e, g in zip(elbow, hand)], wide * 1.05, wide * 1.25), .03)
            sl = sl + np.sin((x + y * 1.3 + z) * 38) * .005; d = smin(d, sl, .035); d = smin(d, limb(X, y, z, [e + (g - e) * .6 for e, g in zip(elbow, hand)], hand, .036, .032), .008); d = smin(d, egg(X - hand[0], y - hand[1], z - hand[2], .042, .046, .05), .02)
        if kind == 'jug':
            arm(-1, (-.34, 1.16, .10), (-.13, 1.13, .36)); arm(1, (.33, 1.17, .10), (.13, 1.24, .36)); jx, jy, jz = X, y - 1.2, z - .40; c, s = math.cos(.95), math.sin(.95); jy, jz = jy * c + jz * -s, jy * s + jz * c
            jr = np.interp(jy, [-.2, -.12, .02, .12, .17, .24], [.05, .10, .125, .06, .05, .078]); jug = np.maximum(length(jx, jz) - jr, np.abs(jy) - .22); d = np.minimum(d, smax(jug, -(np.maximum(length(jx, jz) - jr + .02, -(jy - .1))), .01) * .8)
        if kind == 'elder':
            arm(1, (.36, 1.17, .08), (.40, 1.22, .33)); arm(-1, (-.33, 1.15, .06), (-.10, 1.10, .27)); d = np.minimum(d, limb(X, y, z, (.40, 0, .36), (.40, 2.12, .32), .026, .022)); d = smin(d, ring(X - .40, y - 2.2, (z - .32), .0, .075), .03)
        if kind == 'reader':
            arm(1, (.33, 1.13, .09), (.12, 1.17, .33)); arm(-1, (-.33, 1.13, .09), (-.12, 1.17, .33)); by, bz = y - 1.24, z - .37; c, s = math.cos(.75), math.sin(.75); by, bz = by * c + bz * s, -by * s + bz * c
            for s in (-1, 1): d = np.minimum(d, box(X - s * .088, by + np.abs(X) * .1, bz + .02 - np.abs(X) * .22, .088, .118, .02, .006))
        if kind == 'crown': arm(1, (.36, 1.2, .1), (.42, 1.36, .40)); arm(-1, (-.34, 1.14, .02), (-.22, 1.03, .22))
        for s in (-1, 1): d = smin(d, egg(X - s * .13, y - .035, z - .30, .055, .045, .12), .02)   # toes under the hem
        d = np.minimum(d, rod(x, y, z, .47, -.12, .0, .02)); return d
    return f, ((-.58, -.15, -.52), (.58, 2.46, .60))

def pedestal():
    def f(x, y, z):
        d = box(x, y - .12, z, .72, .12, .72, .03); d = np.minimum(d, box(x, y - .32, z, .62, .10, .62, .04)); body = box(x, y - .85, z, .50, .5, .50, .02)
        for k in range(4): X, Z = turn(x, z, k * math.pi / 2); body = np.maximum(body, -box(X, y - .86, Z - .52, .34, .33, .045, .02)); body = np.minimum(body, ring(X, Z - .475, y - .86, .17, .028))
        d = np.minimum(d, body); d = np.minimum(d, box(x, y - 1.42, z, .58, .06, .58, .03)); return np.minimum(d, box(x, y - 1.53, z, .66, .06, .66, .025))
    return f, ((-.8, -.05, -.8), (.8, 1.65, .8))

def fountain():
    """An eight-sided basin with a stem and a dish: its water is drawn apart, at .62 and 1.62."""
    def f(x, y, z):
        a = np.arctan2(z, x); q = length(x, z); s = math.pi / 4; e = q * np.cos((a % s) - s / 2)
        d = np.maximum(e - 2.55, np.abs(y - .1) - .1) ; w = np.maximum(np.abs(e - 2.2) - .16, np.abs(y - .42) - .40); d = smin(d, w, .02); lip = np.maximum(np.abs(e - 2.2) - .24, np.abs(y - .80) - .06); d = smin(d, lip - .015, .02); d = np.minimum(d, np.maximum(e - 2.2, np.abs(y - .12) - .1))
        for k in range(8): X, Z = turn(x, z, (k + .5) * s); d = np.minimum(d, box(X - 2.37, y - .42, Z, .05, .25, .55, .02)); d = smin(d, ball(X - 2.42, y - .44, Z, .1) + .02, .03)
        st = np.interp(y, [.1, .3, .5, .75, 1.0, 1.2, 1.36], [.42, .34, .2, .26, .17, .15, .28]); d = smin(d, np.maximum((q - st + np.abs(np.sin(a * 6)) * .018) * .85, np.abs(y - .72) - .66), .03)
        dish = np.maximum(np.abs(length(q, (y - 2.05) * 1.25) - .95) - .05, y - 1.72) * .8; d = smin(d, dish, .04); d = smin(d, ring(x, y - 1.70, z, .84, .045), .02); d = np.minimum(d, rod(x, y, z, .2, 1.2, 1.86)); return d
    return f, ((-2.75, -.05, -2.75), (2.75, 1.95, 2.75))

def pediment(w=3.6):
    """What the columns carry: a beam with a row of teeth, and a low gable over it. Its underside is y=0, it faces +z and is 1.6 m deep."""
    def f(x, y, z):
        D = .85; d = box(x, y - .16, z, w, .16, D - .06, .015); d = np.minimum(d, box(x, y - .47, z, w - .03, .15, D - .09, .015)); X = (x + .1) % .2 - .1; d = np.minimum(d, np.maximum(box(X, y - .68, z, .06, .07, D + .02, .008), np.abs(x) - w)); d = np.minimum(d, box(x, y - .81, z, w + .16, .06, D + .13, .02))
        sl = .36; top = .87 + (w + .16 - np.abs(x)) * sl; g = np.maximum(y - top + .06, .84 - y); d = np.minimum(d, np.maximum(g, np.abs(z) - D + .12) * .93); rake = np.maximum(np.abs(y - top) - .075, np.abs(z) - D - .13); d = np.minimum(d, np.maximum(rake * .93, .8 - y))
        # in the gable, a sun with rays between two sheaves
        zz = z - D + .12; a = np.arctan2(y - 1.42, x); q = length(x, y - 1.42); d = np.minimum(d, length(np.maximum(q - .27, 0), zz) - .05); d = np.minimum(d, np.maximum(np.maximum(np.abs(q - .42) - .10, np.abs(zz) - .035), np.abs(np.sin(a * 6)) * q * .3 - .045))
        for s in (-1, 1):
            for k in range(5): d = np.minimum(d, np.maximum(limb(x, y, zz, (s * (1.15 + k * .09), .94, 0), (s * (.85 + k * .22), 1.50 - abs(k - 1.5) * .10, 0), .024, .05), np.abs(zz) - .05))
        return d
    return f, ((-w - .35, -.05, -1.05), (w + .35, .95 + w * .36 + .25, 1.05))

def steps(w=3.6):
    def f(x, y, z): return np.minimum(np.minimum(box(x, y + .17, z, w + .6, .33, 1.65, .02), box(x, y + .0, z, w + .32, .32, 1.37, .02)), box(x, y - .16, z, w + .04, .32, 1.09, .02))
    return f, ((-w - .7, -.55, -1.75), (w + .7, .55, 1.75))

# ---- from a field to triangles ----
def mesh(f, bounds, cell, faces, soft=0.):
    lo, hi = np.array(bounds[0], F), np.array(bounds[1], F); n = np.ceil((hi - lo) / cell).astype(int) + 1
    ax = [lo[i] + np.arange(n[i], dtype=F) * cell for i in range(3)]; g = np.meshgrid(*ax, indexing='ij'); d = f(*g).astype(F)
    # closed at the sides of its box
    for i in range(3):
        for s in (0, -1): k = [slice(None)] * 3; k[i] = s; d[tuple(k)] = np.maximum(d[tuple(k)], cell)
    v, t, _, _ = marching_cubes(d, 0); v = v[:, :].astype(F) * cell + lo
    if len(t) > faces: v, t = fast_simplification.simplify(v, t.astype(np.int32), target_count=faces, agg=5)
    s = gaussian_filter(d, soft) if soft else d; gr = np.gradient(s, cell); at = ((v - lo) / cell).T
    N = np.stack([map_coordinates(q, at, order=1, mode='nearest') for q in gr], 1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    # Unity takes the side as the front from which the corners run clockwise: there the cross product of two sides points out of the shape
    f0 = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); back = (f0 * N[t].mean(1)).sum(1) < 0; t = t.copy(); t[back] = t[back][:, [0, 2, 1]]
    # how shut in each point is: walk out along its normal and see how soon the field grows
    ao = np.zeros(len(v), F); span = float((hi - lo).max()); S = [span * k for k in (.006, .014, .03, .06, .11)]
    for i, h in enumerate(S): e = map_coordinates(d, ((v + N * h - lo) / cell).T, order=1, mode='nearest'); ao += np.clip((h - e) / h, 0, 1) * .5 ** i
    ao = np.clip(1 - ao * .62, .12, 1)
    curve = np.clip((map_coordinates(gaussian_filter(d, 2.5), at, order=1)) / cell * .5 + .5, 0, 1)   # edges stand proud, corners lie deep
    return v, N, t, np.stack([ao, curve], 1).astype(F)

def ivy(seed, wide, high, hang, far=False):
    """Leaves of ivy over a wall (its face is z=0): climbing up from the foot, or hanging down from y=0."""
    R = np.random.default_rng(seed); v, n, c, t = [], [], [], []; stems = []
    for s in range(int(wide * 5)):
        x = R.uniform(-wide, wide); y = 0.; L = high * R.uniform(.35, 1) * (1 - .45 * abs(x) / wide); pts = [(x, 0.)]; d = -1 if hang else 1
        while abs(y) < L: x += R.normal() * .07; y += d * .11; pts.append((x, y))
        stems.append((pts, L))
    leaf = [(0, 0), (.42, -.12), (.5, .28), (.2, .42), (0, 1.), (-.2, .42), (-.5, .28), (-.42, -.12)]
    for pts, L in stems:
        for j, (x, y) in enumerate(pts):
            if far and j % 3: continue
            for k in range(1 if far else 3):
                s = (2.3 if far else 1) * R.uniform(.09, .17) * (1.1 - .4 * abs(y) / high); X, Y, Z = x + R.normal() * .09, y + R.normal() * .06, R.uniform(.02, .16); r = R.normal() * .7 + math.pi; up = R.uniform(.25, .8); sh = R.uniform(.62, 1.1) * (.7 + .3 * min(1, Z / .1)); b = len(v)
                N = np.array([R.normal() * .35, up, 1.]); N /= np.linalg.norm(N); U = np.cross([0, 1, 0], N); U /= np.linalg.norm(U); W = np.cross(N, U); ca, sa = math.cos(r), math.sin(r)
                for i, (a, e) in enumerate([(0, .22)] + leaf):
                    p = np.array([X, Y, Z]) + (U * (a * ca - e * sa) + W * (a * sa + e * ca)) * s + N * (s * (.0 if i == 0 else -.12)); v.append(p); m = N + (p - [X, Y, Z]) * 2; n.append(m / np.linalg.norm(m)); g = sh * (1.12 if i == 0 else .95); c.append((g * .95, g, g * .85))
                for i in range(1, 9):
                    q = (b, b + i, b + 1 + i % 8); g = np.cross(v[q[1]] - v[q[0]], v[q[2]] - v[q[0]]); t.append(q if g @ N > 0 else (q[0], q[2], q[1]))
    return np.array(v, F), np.array(n, F), np.array(t), np.array(c, F)

# ---- turned and squared stone, whose edges must stay true: drawn as outlines rather than taken from a field ----
def turned(parts):
    """Each part: (outline of (width, height) from the foot up, sides, how deep its flutes, wide and deep for a squared one). Normals break where the outline does."""
    V, N, T, C = [], [], [], []
    for line, sides, flute, sq in parts:
        p = np.array(line, float); seg = np.diff(p, axis=0); nr = np.stack([seg[:, 1], -seg[:, 0]], 1); nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-9
        rows = []   # outline points with their normals, doubled at a sharp corner
        for i in range(len(p)):
            a, b = nr[max(i - 1, 0)], nr[min(i, len(nr) - 1)]
            if a @ b > .72: m = a + b; rows.append((p[i], m / np.linalg.norm(m)))
            else: rows += [(p[i], a), None, (p[i], b)]
        if sq: ring_ = [(x, z, nx, nz) for x, z, nx, nz in ((-1, 1, 0, 1), (1, 1, 0, 1), (1, 1, 1, 0), (1, -1, 1, 0), (1, -1, 0, -1), (-1, -1, 0, -1), (-1, -1, -1, 0), (-1, 1, -1, 0))]
        else:
            ring_ = []
            for i in range(sides + 1): a = -2 * math.pi * i / sides; ring_.append((math.cos(a), math.sin(a), math.cos(a), math.sin(a)))
        m = len(ring_); last = None
        for q in rows:
            if q is None: last = None; continue
            (r, y), (nx, ny) = q; k0 = len(V)
            for i, (x, z, ax, az) in enumerate(ring_):
                k = (i % 4) / 4 if flute else 0; dent = flute * math.sin(k * math.pi) ** .8 if flute else 0; ao = 1 - 7. * dent
                if sq: V.append((x * (r + sq[0]), y, z * (r + sq[1])))
                else: V.append((x * (r - dent), y, z * (r - dent)))
                t = (0, .75, 0, -.75)[i % 4] if flute else 0   # inside a flute the wall leans to its middle
                N.append((ax * nx - az * t * nx, ny, az * nx + ax * t * nx)); C.append((ao, .52 if dent else .60))
            if last is not None:
                for i in range(m - 1):
                    if sq and i % 2: continue
                    a, b, c, d = last + i, last + i + 1, k0 + i, k0 + i + 1; T += [(a, c, b), (b, c, d)]
            last = k0
    V, N, T, C = np.array(V, F), np.array(N, F), np.array(T), np.array(C, F); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    f0 = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); T = T[(f0 ** 2).sum(1) > 1e-14]; f0 = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); back = (f0 * N[T].mean(1)).sum(1) < 0; T[back] = T[back][:, [0, 2, 1]]
    return V, N, T, C
def shade(m, f):
    """How shut in each point is, asked of the field of the same shape."""
    v, n, t, c = m; ao = np.zeros(len(v), F)
    for i, h in enumerate((.03, .07, .15, .3)): e = f(*(v + n * h).T.astype(float)); ao += np.clip((h - e) / h, 0, 1) * .5 ** i
    c = c.copy(); c[:, 0] *= np.clip(1 - ao * .6, .15, 1); return v, n, t, c
def slab(a, c, y0, y1, e): return ([(-e, y0), (0, y0 + e), (0, y1 - e), (-e, y1), (-min(a, c), y1)], 4, 0, (a, c))
def bulge(R, y, r, n): return [(R + r * math.cos(a), y + r * math.sin(a)) for a in np.linspace(-math.pi / 2, math.pi / 2, n)]
def column_mesh(far):
    h, r = 4.6, .36; hi = h - .62; sides = 14 if far else 30; n = 3 if far else 7
    R = lambda y: r * (1 - .16 * max(0, (y - .62) / (hi - .62)) ** 1.7 + .02 * math.sin((y - .62) / (hi - .62) * math.pi))
    shaft = [(R(.62) + .045, .56), (R(.62) + .01, .64)] + [(R(y), y) for y in np.linspace(.72, hi - .08, 3 if far else 7)]
    parts = [slab(.54, .54, 0, .2, .02), (bulge(.40, .295, .095, n) + bulge(.352, .505, .06, n), sides, 0, None), (shaft, 14 if far else 72, 0 if far else .028, None),
        (bulge(R(hi), hi - .04, .035, 3 if far else 5) + [(R(hi) + .01, hi + .02)] + [(r * (.86 + .62 * e ** 1.6), hi + .34 * e) for e in np.linspace(.1, 1, 3 if far else 6)] + [(.5, h - .25), (.5, h - .2)], sides, 0, None), slab(.585, .585, h - .2, h, .02)]
    return shade(turned(parts), column(plain=True)[0])
def pedestal_mesh(far):
    e = .012; parts = [slab(.72, .72, 0, .24, .02), ([(.12, .24), (.12, .30), (.07, .36), (.02, .39), (0, .42)], 4, 0, (.5, .5)), ([(0, .42), (0, 1.32), (.03, 1.36), (.09, 1.42)], 4, 0, (.5, .5)), slab(.66, .66, 1.42, 1.59, .02)]
    if not far:
        for k in range(4):
            for x0, x1, y0, y1 in ((-.40, .40, 1.20, 1.26), (-.40, .40, .50, .56), (-.40, -.34, .56, 1.20), (.34, .40, .56, 1.20)):   # a raised frame on each side
                a, b = (x1 - x0) / 2, .012; v, n, t, c = turned([slab(a, b, y0, y1, .006)]); parts.append(('raw', v + np.array([(x0 + x1) / 2, 0, .5 + b], F), n, t, c, k))
    out = [turned([q for q in parts if q[0] != 'raw'])]
    for q in parts:
        if q[0] == 'raw':
            _, v, n, t, c, k = q; ca, sa = (1, 0, -1, 0)[k], (0, 1, 0, -1)[k]; g = lambda a: np.stack([a[:, 0] * ca + a[:, 2] * sa, a[:, 1], a[:, 2] * ca - a[:, 0] * sa], 1).astype(F); out.append((g(v), g(n), t, c))
    return shade(join(out), pedestal()[0])
def join(ms): b = np.cumsum([0] + [len(m[0]) for m in ms]); return np.concatenate([m[0] for m in ms]), np.concatenate([m[1] for m in ms]), np.concatenate([m[2] + b[i] for i, m in enumerate(ms)]), np.concatenate([m[3] for m in ms])
def steps_mesh(far): w = 3.6; return shade(turned([slab(w + .6, 1.65, -.5, .16, .03), slab(w + .32, 1.37, -.32, .32, .03), slab(w + .04, 1.09, -.16, .48, .03)]), steps()[0])
DRAWN = {'column': column_mesh, 'pedestal': pedestal_mesh, 'steps': steps_mesh}

SHAPES = {}   # name: (field, cell, triangles near, triangles far, how soft its normals, material)
for i, k in enumerate((3, 8, 14, 21)): SHAPES['cliff_%s' % 'abcd'[i]] = (cliff(k), .075, 3600, 620, .7, 'rock')
for i, k in enumerate((31, 32)): SHAPES['stack_%s' % 'ab'[i]] = (stack(k), .06, 2200, 420, .7, 'rock')
for i, (k, n) in enumerate(((41, 1), (42, 2), (43, 0))): SHAPES['boulder_%s' % 'abc'[i]] = (boulder(k, n), .04, 1100, 220, .7, 'rock')
SHAPES['fountain'] = (fountain(), .032, 5200, 900, .6, 'marble')
SHAPES['pediment'] = (pediment(), .026, 4200, 420, .5, 'marble')
for k in DRAWN: SHAPES[k] = (None, None, None, k != 'steps', None, 'marble')
for i, k in enumerate(('jug', 'elder', 'reader', 'crown')): SHAPES['statue_' + k] = (figure(i + 1, k), .0095, 10000, 1100, .8, 'marble')

def make(name):
    if name in DRAWN: return [(name + e, DRAWN[name](bool(e)), 'marble') for e in (('', '_far') if SHAPES[name][3] else ('',))]
    (f, b), cell, near, far, soft, mat = SHAPES[name]; o = [(name, mesh(f, b, cell, near, soft), mat)]
    if far: o.append((name + '_far', mesh(f, b, cell * 1.8, far, soft), mat))
    return o

class Pack:
    def __init__(s): s.h = {'kind': 'world', 'prims': {}, 'meshes': []}; s.b = b''
    def add(s, a): s.b += b'\0' * (-len(s.b) % 4); o = len(s.b); s.b += a.tobytes(); return o
    def mesh(s, name, m, mat):
        v, n, t, c = m; q = (np.frombuffer(v.astype(F).tobytes(), np.uint32) + 0x200) & 0xfffffc00; nn = np.zeros((len(v), 4), np.int8); nn[:, :3] = np.round(n * 127)
        ch = [('uv', 2, c)] if c.shape[1] == 2 else [('uv', 2, np.tile(np.array([[.375, .375]], F), (len(v), 1))), ('color', 3, c)]
        s.h['prims'][name] = [[len(s.h['meshes']), mat]]; big = len(v) > 65535
        s.h['meshes'].append({'name': name, 'n': len(v), 'i': int(t.size), 'skin': False, 'pos': s.add(q), 'nor': s.add(nn), 'ch': [{'k': k, 'c': d, 'o': s.add(((np.frombuffer(a.astype(F).tobytes(), np.uint32) + 0x800) & 0xfffff000))} for k, d, a in ch], 'big': big, 'idx': s.add(t.astype(np.uint32 if big else np.uint16).ravel())})
    def write(s, path):
        h = json.dumps(s.h).encode(); h += b' ' * (-len(h) % 4); open(path, 'wb').write(gzip.compress(struct.pack('<II', 0x314e4445, len(h)) + h + s.b, 9, mtime=0))

# ---- pictures that repeat without a seam ----
def field(seed, n, cells, octaves=5, gain=.5):
    o = np.zeros((n, n)); a = 1.; R = np.random.default_rng(seed); y, x = np.mgrid[0:n, 0:n] / n; w = 0
    for k in range(octaves):
        c = cells * 2 ** k; g = R.uniform(-1, 1, (c, c)); X, Y = x * c, y * c; i, j = X.astype(int), Y.astype(int); u, v = X - i, Y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10)
        o += a * ((g[j % c, i % c] * (1 - u) + g[j % c, (i + 1) % c] * u) * (1 - v) + (g[(j + 1) % c, i % c] * (1 - u) + g[(j + 1) % c, (i + 1) % c] * u) * v); w += a; a *= gain
    return o / w
def cells(seed, n, c):
    """How far each point is from the nearest and the next of scattered seeds."""
    R = np.random.default_rng(seed); p = R.uniform(0, 1, (c, c, 2)); y, x = np.mgrid[0:n, 0:n] / n * c; i, j = x.astype(int), y.astype(int); d = []
    for b in (-1, 0, 1):
        for a in (-1, 0, 1): q = p[(j + b) % c, (i + a) % c]; d.append(np.hypot(i + a + q[..., 0] - x, j + b + q[..., 1] - y))
    d = np.sort(np.stack(d), 0); return d[0], d[1]
def bend(a, dx, dy): n = a.shape[0]; y, x = np.mgrid[0:n, 0:n].astype(float); return map_coordinates(a, [y + dy * n, x + dx * n], order=1, mode='grid-wrap')
def bumps(h, k): dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; n = np.stack([-dx, dy, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5
def save(name, a, q=92):
    from PIL import Image
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(OUT + 'Textures/' + name, **({'quality': q} if name.endswith('jpg') else {}))
def pictures():
    n = 512; a, b, c = field(1, n, 4), field(2, n, 4), field(3, n, 9)
    # rock: flat facets with fine cracks and grain; grey only, the shader gives the colour
    d1, d2 = cells(4, n, 6); d1, d2 = bend(d1, a * .05, b * .05), bend(d2, a * .05, b * .05); crack = np.clip((d2 - d1) * 7, 0, 1); e1, e2 = cells(5, n, 15); e1, e2 = bend(e1, b * .03, c * .03), bend(e2, b * .03, c * .03); fine = np.clip((e2 - e1) * 6, 0, 1); grain = field(6, n, 32, 4, .7)
    h = crack * .30 + fine * .12 + a * .5 + c * .22 + grain * .12; g = .62 + a * .16 + c * .12 + grain * .12 - (1 - crack) * .16 - (1 - fine) * .06; save('world_rock.jpg', np.stack([g, g, g], -1)); save('world_rock_n.jpg', bumps(h, 5.5))
    # marble: long veins, bent twice
    w1 = np.abs(bend(field(7, n, 3, 4), a * .22, b * .22)); w2 = np.abs(bend(field(8, n, 5, 4), b * .16, c * .2)); vein = np.clip(1 - w1 * 9, 0, 1) ** 1.6 * .8 + np.clip(1 - w2 * 13, 0, 1) ** 2 * .45; m = .93 + a * .05 - vein * .30 * np.clip(.65 + b * 1.6, .1, 1); warm = np.clip(b, 0, 1) * .05
    save('world_marble.jpg', np.stack([m, m - warm * .35, m - warm], -1))
    # noise for the shaders: broad, fine, cells, streaks (for falling and running water, stretched along v)
    z1, _ = cells(9, 256, 8); z2, _ = cells(10, 256, 16); sm = field(11, 256, 4, 5) * .5 + .5; fi = field(12, 256, 16, 4) * .5 + .5; ce = 1 - np.clip(z1 * .75 + z2 * .35, 0, 1); st = np.zeros((256, 256)); R = np.random.default_rng(13)
    for k, wv in ((32, .5), (64, .3), (128, .2)): g = R.uniform(0, 1, (4, k)); y, x = np.mgrid[0:256, 0:256]; X, Y = x / 256 * k, y / 64.; i, j = X.astype(int), Y.astype(int); u, v = X - i, Y - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); st += wv * ((g[j % 4, i % k] * (1 - u) + g[j % 4, (i + 1) % k] * u) * (1 - v) + (g[(j + 1) % 4, i % k] * (1 - u) + g[(j + 1) % 4, (i + 1) % k] * u) * v)
    st = (st - st.min()) / np.ptp(st); save('world_noise_n.png', np.stack([sm, fi, ce, st], -1))

if __name__ == '__main__':
    want = sys.argv[1:]; P = Pack(); names = want or list(SHAPES)
    if not want: pictures()
    with ProcessPoolExecutor(4) as ex:
        for o in ex.map(make, [n for n in names if n in SHAPES]):
            for n, m, mat in o: P.mesh(n, m, mat); print(n, len(m[0]), len(m[2]))
    for n, (s, w, h, d) in {'ivy_climb_a': (1, 1.1, 3.4, False), 'ivy_climb_b': (2, .8, 2.3, False), 'ivy_hang_a': (3, 1.5, 2.8, True), 'ivy_hang_b': (4, 1., 1.8, True)}.items(): P.mesh(n, ivy(s, w, h, d), 'ivy'); P.mesh(n + '_far', ivy(s, w, h, d, True), 'ivy'); print(n, P.h['meshes'][-1]['i'] // 3)
    path = '/tmp/world.bytes' if want else OUT + 'Models/world.bytes'; P.write(path); print(os.path.getsize(path))
