"""Makes the pictures of what the world is built from, by arithmetic only: each surface is first a relief (how high every point stands), and its colour,
bumps, hollows and shine all follow from that relief, as they do in life.
    pip install numpy scipy pillow
    python3 Tools/surfaces/make.py [names...]       (writes Resources/Eden/Textures; about a minute)
For each name: name.jpg the colour, name_n.jpg the bumps, name_m_n.jpg red how open to the sky, green how smooth, blue how high (0 deepest)."""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as N
from scipy.spatial import cKDTree

OUT = os.environ.get('OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../Assets/Eden/Resources/Eden/Textures')
n = 1024
Y, X = np.mgrid[0:n, 0:n] / n

def norm(a): return (a - a.min()) / (a.max() - a.min())
def S(a, lo, hi): t = np.clip((a - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)
def even(a): return N.uniform_filter(np.argsort(np.argsort(a, axis=None)).reshape(a.shape) / a.size, 3, mode='wrap')   # every level equally common
def fft(seed, slope, lo=1, hi=n, sx=1., sy=1.):
    """Noise that repeats without a seam. slope: 1 rough, 2 smooth; lo, hi: waves a picture; sx, sy: under 1, it changes slowly that way."""
    f = np.fft.fftfreq(n) * n; fy, fx = np.meshgrid(f / sy, f / sx, indexing='ij'); k = np.hypot(fx, fy); k[0, 0] = 1
    a = np.fft.fft2(np.random.default_rng(seed).normal(size=(n, n))) * k ** -slope * (k >= lo) * np.exp(-(k / hi) ** 2); a[0, 0] = 0
    a = np.fft.ifft2(a).real; return a / a.std()
def bend(a, dx, dy): return N.map_coordinates(a, [(Y + dy) * n % n, (X + dx) * n % n], order=1, mode='grid-wrap')
def rgb(h): return (np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255) ** 2.2
def ramp(t, *cs):
    t = np.clip(t, 0, 1) * (len(cs) - 1); i = np.clip(t.astype(int), 0, len(cs) - 2); f = (t - i)[..., None]; c = np.array([rgb(x) for x in cs]); return c[i] * (1 - f) + c[i + 1] * f
def lay(a, b, t): return a * (1 - t[..., None]) + b * t[..., None]

def stones(kx, ky, seed, jitter, warp=.0, stagger=.5):
    """Stones packed together. Gives, for each point: how far to the edge of its stone (in stones), which stone, and where in the stone it is."""
    r = np.random.default_rng(seed); p = []
    for j in range(ky):
        for i in range(kx): p.append((((i + .5 + (j % 2) * stagger + r.uniform(-1, 1) * jitter) / kx) % 1, ((j + .5 + r.uniform(-1, 1) * jitter) / ky) % 1))
    p = np.array(p); m = len(p); q = np.concatenate([p + (a, b) for a in (-1, 0, 1) for b in (-1, 0, 1)]); sc = np.array([kx, ky])
    x = X + fft(seed + 1, 1.6, 2, 40) * warp; y = Y + fft(seed + 2, 1.6, 2, 40) * warp
    at = np.stack([x, y], -1).reshape(-1, 2) * sc; d, i = cKDTree(q * sc).query(at, k=7); a = (q * sc)[i[:, 0]]; e = np.full(len(at), 9.)
    for k in range(1, 7): b = (q * sc)[i[:, k]]; v = b - a; e = np.minimum(e, (((a + b) / 2 - at) * v).sum(1) / np.linalg.norm(v, axis=1))
    return e.reshape(n, n), (i[:, 0] % m).reshape(n, n), (at - a).reshape(n, n, 2)
def each(ident, seed, lo=0, hi=1): return np.random.default_rng(seed).uniform(lo, hi, 4096)[ident]

def save(name, col, h, metres, relief, smooth, deep=1.):
    """h in metres of height; metres: how wide the picture is laid; relief: how strong to draw the bumps; col is linear light."""
    h = h - h.min(); px = metres / n; g = lambda s: N.gaussian_filter(h, s, mode='wrap')
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px) * relief; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px) * relief
    v = np.stack([-dx, dy, np.ones_like(h)], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True)
    ao = np.ones_like(h)
    for s in (2, 6, 16, 40): ao *= 1 - np.clip((g(s) - h) / (s * px) * .55 * deep, 0, .6)
    col = col * (.55 + .45 * ao[..., None])   # dust and shade gather in what is deep; the rest of the shade is left to the light
    c = np.clip(col, 0, 1) ** (1 / 2.2) * 255
    Image.fromarray(c.astype('uint8')).save(f'{OUT}/{name}.jpg', quality=88)
    Image.fromarray(((v * .5 + .5) * 255).astype('uint8')).save(f'{OUT}/{name}_n.jpg', quality=90)
    Image.fromarray((np.stack([ao, np.clip(smooth, 0, 1), norm(h)], -1) * 255).astype('uint8')).save(f'{OUT}/{name}_m_n.jpg', quality=88)
    print(name, 'middle', np.round(col.mean((0, 1)), 3), 'height', round(float(h.max()), 4))

MADE = {}
def made(f): MADE[f.__name__] = f; return f

grain = lambda s, k=1.: fft(s, .6, 60, 900) * k
def rockface(seed, amount=1.):
    """The face of a broken stone: broad dents, sharp little ridges, pits and grain, in millimetres."""
    a = fft(seed, 1.7, 3, 200); b = 1 - np.abs(fft(seed + 1, 1.35, 8, 400)) ; pit = S(fft(seed + 2, .9, 40, 300), 1.3, 2.6)
    return (a * 3.2 + b * 1.6 + grain(seed + 3) * .45 - pit * 2.6) * .001 * amount

@made
def stone():
    """A rubble wall: rough field stones bedded in pale lime mortar."""
    e, i, q = stones(6, 9, 31, .30, .010); e = e + fft(35, 1.2, 10, 200) * .016 - each(i, 6, 0, .05)
    joint = S(e, .015, .085); round_ = S(e, .0, .30); tilt = (q * np.stack([each(i, 1, -1), each(i, 2, -1)], -1)).sum(-1)
    face = rockface(40, 1.5) + tilt * .012 + each(i, 3, 0, .014); mortar = -.020 + (fft(45, 1.1, 20, 700) * 1.6 + grain(46) * .8) * .001
    h = mortar * (1 - joint) + (face + round_ * .010) * joint
    t = each(i, 4) * .62 + even(fft(47, 1.5, 2, 200)) * .38
    c = ramp(t, '#5d574d', '#7d766a', '#8f8778', '#a49a86', '#857a68'); warm = each(i, 5)
    c = lay(c, c * (1.07, .98, .87), S(warm, .5, .95)); c = lay(c, c * (.93, .98, 1.02), S(warm, .35, .05))
    c *= (1 + .16 * fft(48, .9, 20, 500).clip(-2, 2))[..., None]
    lichen = S(fft(49, 1.2, 6, 160), 1.1, 1.8) * joint; c = lay(c, c * .4 + rgb('#a5a58a') * .6, lichen * .7)
    m = ramp(even(fft(50, 1.2, 4, 400)), '#7f7564', '#958a76', '#a89c87'); c = lay(m, c, S(e, .02, .06))
    save('stone', c, h, 2.0, 1.0, .10 + .10 * joint + .05 * fft(51, 1., 10, 200), .7)

@made
def cobble():
    """River cobbles worn round by feet and wheels, with grit and earth between them."""
    e, i, q = stones(11, 11, 41, .27, .006); joint = S(e, .03, .11); d = np.clip(e, 0, .5) * 2
    dome = np.sqrt(np.clip(1 - (1 - d) ** 2.2, 0, 1)) * .020; tilt = (q * np.stack([each(i, 1, -1), each(i, 2, -1)], -1)).sum(-1) * .005
    h = (dome + tilt + each(i, 3, 0, .009) + rockface(60, .55)) * joint + (.003 + (fft(65, 1., 20, 800) * 1.3 + grain(66)) * .001) * (1 - joint)
    t = each(i, 4) * .75 + even(fft(67, 1.4, 4, 300)) * .25; c = ramp(t, '#4d4a45', '#66625a', '#7a746a', '#8d8578', '#6e675c'); w = each(i, 5)
    c = lay(c, c * (1.08, .97, .86), S(w, .65, .95)); c = lay(c, c * (.92, .97, 1.03), S(w, .3, .05)); c *= (1 + .13 * fft(68, .8, 30, 600).clip(-2, 2))[..., None]
    grit = ramp(even(fft(69, .9, 10, 700)), '#4f4536', '#6d604b', '#85765d'); c = lay(grit, c, joint)
    save('cobble', c, h, 2.4, 1.0, .16 + .30 * S(dome, .010, .020) * joint, .75)

@made
def plaster():
    """Lime plaster put on by hand: trowel sweeps, sand in it, hair cracks, rain stains."""
    sweep = bend(fft(1, 1.5, 3, 90, .45, 1.6), fft(2, 2, 1, 8) * .03, fft(3, 2, 1, 8) * .03); sand = fft(4, .3, 150, 900); crack = np.abs(fft(5, 1.5, 3, 200)); cr = S(crack, .022, .004) * S(fft(6, 1.8, 1, 10), .5, 1.2)
    h = (sweep * 1.5 + fft(7, 1.8, 2, 40) * 1.6 + sand * .28 - cr * 2.2) * .001
    c = ramp(even(fft(8, 1.5, 1, 200)) * .75 + even(sand) * .25, '#bdb09a', '#cdc2ad', '#d6ccb9', '#dbd3c3'); c = lay(c, c * (.90, .84, .72), S(fft(9, 1.7, 2, 60), .6, 2.) * .7); c = lay(c, c * .52, cr * .8)
    save('plaster', c, h, 2.0, 1.1, .10 + .04 * sweep, .8)

def wood(seed, across=1.):
    """Grain that runs down the picture, bent round knots."""
    wx = fft(seed, 1.8, 1, 24, 1, .25) * .012; r = np.random.default_rng(seed + 9); kn = np.zeros((n, n))
    for _ in range(9):
        x, y, s = r.uniform(), r.uniform(), r.uniform(.012, .022); dx = (X - x + .5) % 1 - .5; dy = ((Y - y + .5) % 1 - .5) * .55; q = np.hypot(dx, dy); wx = wx + np.sign(dx) * np.exp(-(q / (s * 2.2)) ** 2) * s * .8; kn = np.maximum(kn, S(q, s, s * .45))
    f = bend(fft(seed + 1, 1.0, 6, 700, .8 * across, .022), wx, 0); ring = np.sin((X + wx * 3) * 2 * np.pi * 26 + fft(seed + 2, 1.8, 1, 12, 1, .1) * 3.5)
    return f, ring, kn
@made
def timber():
    """An oak beam, a few hundred years old: split along the grain, silvered where the rain reaches."""
    f, ring, kn = wood(11); split = S(bend(fft(17, 1.2, 8, 300, 1, .03), fft(18, 1.8, 1, 12) * .01, 0), 1.5, 2.3)
    h = (f * .9 + ring * .5 - split * 9 + kn * 1.5) * .001; t = even(f) * .6 + (ring * .5 + .5) * .2 + even(fft(19, 1.6, 1, 60, 1, .2)) * .2
    c = ramp(t, '#3a3027', '#54473a', '#6b5c4b', '#7d6e5c'); c = lay(c, rgb('#2b211a')[None, None] * np.ones_like(c), np.maximum(split * .85, kn * .7)); save('timber', c, h, 1.0, 1.0, .14 + .05 * f, .6)
@made
def planks():
    """Sawn boards, each its own, with nails."""
    k = 6; b = (X * k).astype(int) % k; u = (X * k) % 1; ed = np.minimum(u, 1 - u) / k; gap = S(ed + fft(21, 1.5, 4, 120, 1, .1) * .0004, .004, .0012); cs = []; hs = []
    f = np.zeros((n, n)); ring = f.copy(); kn = f.copy()
    for j in range(k): a = wood(100 + j * 20); m = b == j; f[m] = a[0][m]; ring[m] = a[1][m]; kn[m] = a[2][m]
    r = np.random.default_rng(4); lift = r.uniform(0, .004, k)[b]; tone = r.uniform(0, 1, k)[b]; bow = (u - .5) ** 2 * r.uniform(-.008, .008, k)[b]
    nail = np.zeros((n, n))
    for j in range(k):
        for y0 in (.12, .62):
            for s in (.28, .72): nail = np.maximum(nail, S(np.hypot(X - (j + s) / k, Y - y0), .0045, .0030))
    h = (f * .55 + ring * .35 + kn) * .001 + lift + bow - gap * .014 + nail * .001; t = even(f) * .5 + (ring * .5 + .5) * .15 + tone * .35
    c = ramp(t, '#4d3f31', '#6e5b46', '#85705a', '#9c876d'); c = lay(c, c * (1.0, .92, .80), S(tone, .5, .9)); c = lay(c, rgb('#2a2019') * np.ones_like(c), np.maximum(kn * .65, gap * .9)); c = lay(c, rgb('#2e2b29') * np.ones_like(c), nail * .85)
    stain = S(N.gaussian_filter(np.roll(nail, 14, 0), (22, 3), mode='wrap'), .02, .2); c = lay(c, c * (.55, .48, .42), stain * .6); save('planks', c, h, 1.5, 1.0, .16 + .05 * f + nail * .3, .7)
@made
def thatch():
    """Straw, thousands of stalks laid down the roof in courses, greyed by weather."""
    r = np.random.default_rng(21); h = np.zeros((n, n)); c = np.zeros((n, n, 3)) + rgb('#4a3f2c'); rows = 5; tones = [rgb(x) for x in ('#6d6048', '#8d7c5b', '#a89570', '#b9a67d', '#7b705a', '#968a72')]
    for q in range(26000):
        row = q % rows; y1 = (row + 1) / rows + r.normal(0, .018); L = r.uniform(.12, .26); x0 = r.uniform(); lean = r.normal(0, .05); m = int(L * n); ys = np.arange(m) / m; hh = .010 + .030 * ys + r.uniform(0, .008) - .012 * S(np.array([y1 * 0 + 0.]), 0, 1)[0]
        yy = ((y1 - L + ys * L) * n).astype(int) % n; xx = (x0 + (ys - .5) * L * lean + .002 * np.sin(ys * 5 + q)) * n; t = tones[r.integers(6)] * r.uniform(.75, 1.2)
        for w, s in ((0, 1.), (1, .93)):
            ix = (xx + w).astype(int) % n; k = hh * s > h[yy, ix]; h[yy[k], ix[k]] = (hh * s)[k]; c[yy[k], ix[k]] = t * (1 if w == 0 else .72)
    mo = S(fft(24, 1.6, 2, 60), .9, 2.) * .55; c = lay(c, c * (.62, .78, .45), mo); c *= (.88 + .24 * even(fft(25, 1.7, 1, 30)))[..., None]; save('thatch', c, h * .8, 1.6, .55, np.full((n, n), .10), .45)

def tiles(name, k, rows, seed, cols, rough, curve, chip):
    y = Y * rows; row = y.astype(int); v = y % 1; r = np.random.default_rng(seed); off = r.uniform(0, 1, rows)[row] * .3 + (row % 2) * .5; x = X * k + off; i = (x.astype(int) % k) + row * k; u = x % 1
    wob = each(i, seed + 1, -.05, .05); low = each(i, seed + 2, -.06, .05) + fft(seed + 3, 1.2, 10, 200) * chip; ed = np.minimum(u, 1 - u); gap = S(ed + fft(seed + 4, 1.2, 8, 200) * .006, .045, .012)
    lip = S(v + low * 1.0, .90, .975); v2 = np.clip(v, 0, 1); lift = each(i, seed + 5, 0, .006); yaw = (u - .5) * each(i, seed + 6, -.006, .006)
    h = v2 * .024 * (1 - lip) + lift + yaw + (np.cos((u - .5) * np.pi) * curve) - gap * .016 + rockface(seed + 7, rough)
    t = each(i, seed + 8) * .7 + even(fft(seed + 9, 1.4, 3, 300)) * .3; c = ramp(t, *cols); c *= (1 + .10 * fft(seed + 10, .8, 30, 600).clip(-2, 2))[..., None]; c = lay(c, c * .42, np.maximum(gap, lip) * .85)
    c = lay(c, rgb('#8c8c72') * np.ones_like(c), S(fft(seed + 11, 1.2, 5, 200), 1.1, 1.9) * .55 * (1 - gap)); c = lay(c, c * (.62, .66, .52), S(fft(seed + 12, 1.7, 2, 40), .5, 1.8) * .55); c *= (.72 + .28 * S(v, 0, .35))[..., None]
    return c, h
@made
def tile(): c, h = tiles('tile', 9, 8, 200, ('#6f3f2e', '#8a5038', '#9d6146', '#a87355', '#7d4c3a'), .35, .010, .012); save('tile', c, h, 1.6, .8, np.full((n, n), .15), .6)
@made
def shingle(): c, h = tiles('shingle', 8, 8, 300, ('#4c443b', '#655a4d', '#7b6f60', '#8a8072', '#6a6157'), .20, .0, .02); f = wood(330)[0]; c *= (1 + .16 * f.clip(-2, 2))[..., None]; save('shingle', c, h + f * .0006, 1.6, .9, np.full((n, n), .12), .6)
@made
def bark():
    """Oak bark: long plates, deep furrows."""
    w = fft(71, 1.7, 2, 40) * .018; f = np.abs(bend(fft(72, 1.25, 4, 200, 1.1, .30), w, w)); f2 = np.abs(bend(fft(73, 1.1, 12, 400, 1, .35), w, w)); pl = S(f, .03, .75); h = pl * .020 + S(f2, 0, 1.) * .005 + (grain(74) * .5 + fft(75, 1.2, 20, 400) * 1.2) * .001
    c = ramp(pl * .6 + even(fft(76, 1.2, 4, 400)) * .4, '#2b241d', '#4a4036', '#6a5e50', '#84796a'); c = lay(c, c * (.72, .92, .52), S(fft(77, 1.5, 3, 80), .8, 1.9) * .6); save('bark', c, h, 1.2, 1.0, np.full((n, n), .08), .7)
@made
def ground_earth():
    """Trodden earth with small stones pressed into it."""
    soil = fft(81, 1.35, 2, 500); h = (soil * 2.6 + grain(82) * 1.0) * .001; c = ramp(even(soil) * .5 + even(fft(83, 1.0, 30, 700)) * .5, '#4d3f30', '#66563f', '#7b6950', '#8d7b61')
    for s, (k, keep, big) in enumerate(((60, .16, .0042), (28, .10, .009))):
        e, i, q = stones(k, k, 84 + s, .3, .002); on = each(i, 5) < keep; a = each(i, 8, 0, 6.28); u = q[..., 0] * np.cos(a) + q[..., 1] * np.sin(a); w = q[..., 1] * np.cos(a) - q[..., 0] * np.sin(a); d = np.hypot(u, w * each(i, 9, 1.1, 1.9)) / each(i, 6, .20, .46) + fft(89 + s, 1.1, 20, 300) * .10; st = S(d, 1., .82) * on; h = np.maximum(h, st * (np.sqrt(np.clip(1 - d * d, 0, 1)) * big + .001)); c = lay(c, ramp(each(i, 7), '#4f473b', '#6a6051', '#7c7262', '#8d8474'), st)
    save('ground_earth', c, h, 2.9, 1.0, .08 + .06 * even(soil), .8)
@made
def ground_grass():
    """Turf seen from above: thousands of short blades lying every way over earth."""
    r = np.random.default_rng(61); h = np.zeros((n, n)); c = ramp(even(fft(62, 1.1, 8, 500)), '#2e2a1a', '#3d3822'); m = 40; t = np.arange(m) / m; pal = [rgb(x) for x in ('#3f4d22', '#4f5e2a', '#5f6d33', '#6f7a3e', '#8a8551', '#9c9262')]; pw = [.2, .27, .24, .16, .08, .05]
    for q in range(46000):
        x, y, a, L = r.uniform(), r.uniform(), r.uniform(0, 6.283), r.uniform(.012, .030); b = r.normal(0, .9); z = r.uniform(.2, 1.) * (q / 46000 * .6 + .4); xx = (x + np.cos(a + b * t) * t * L) * n; yy = (y + np.sin(a + b * t) * t * L) * n; k = pal[r.choice(6, p=pw)] * r.uniform(.75, 1.2)
        for w in (0, 1):
            ix = (xx - np.sin(a) * w).astype(int) % n; iy = (yy + np.cos(a) * w).astype(int) % n; hh = z * (.4 + .6 * np.sin(t * 2.6)) - w * .04; g = hh > h[iy, ix]; h[iy[g], ix[g]] = hh[g]; c[iy[g], ix[g]] = (k * (1 - w * .2) * (.55 + .45 * t[:, None]))[g]
    save('ground_grass', c, h * .012, 2.2, .7, .10 + .10 * h, .35)
@made
def world_rock():
    """Weathered rock, near grey: the shader gives it the land's colour."""
    a = fft(91, 1.55, 2, 300); r = 1 - np.abs(bend(fft(92, 1.35, 3, 300), a * .008, a * .006)); e, _, _ = stones(5, 7, 97, .4, .03); e2, _, _ = stones(13, 11, 98, .4, .02); f = np.maximum(S(e, .035, .0) * S(fft(93, 1.6, 1, 20), -.4, .8), S(e2, .045, 0) * .5 * S(fft(99, 1.6, 1, 20), 0, 1.)) ; h = (a * 9 + r * 7 + grain(94) * .7 - f * 9 - S(fft(95, .9, 40, 300), 1.4, 2.6) * 3) * .001
    t = even(a) * .25 + even(r) * .3 + even(fft(96, 1.0, 10, 700)) * .45; c = ramp(t, '#6c6c6c', '#8f8f8f', '#a8a8a8', '#c4c4c4'); c = lay(c, c * .45, f * .8); save('world_rock', c, h, 4., 1.0, .10 + .06 * t, .7)
@made
def world_marble():
    """Old marble: soft clouds, grey veins, a worn polish."""
    w = fft(101, 1.7, 1, 40) * .03; v1 = np.abs(bend(fft(102, 1.6, 1, 60), w, w)); v2 = np.abs(bend(fft(103, 1.4, 3, 150), w, w)); ve = np.maximum(S(v1, .07, 0) * .8, S(v2, .05, 0) * .35) * S(fft(104, 1.8, 1, 12), -.6, 1.)
    c = ramp(even(fft(105, 1.6, 1, 200)), '#b9b6af', '#cbc8c0', '#d6d3cb'); c = lay(c, rgb('#77777a') * np.ones_like(c), ve * .75); h = (fft(106, 1.5, 3, 300) * .35 + grain(107) * .06 - ve * .5 - S(fft(108, .9, 30, 300), 1.8, 2.8) * 1.0) * .001; save('world_marble', c, h, 3., 1.0, .42 + .08 * fft(109, 1.4, 3, 100), .6)

if __name__ == '__main__':
    for k in sys.argv[1:] or MADE: MADE[k]()
