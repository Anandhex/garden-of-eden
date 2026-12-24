"""Bakes Resources/Eden/Models/world_vol.bytes: 64x64x64 points of cloud noise that repeats, two numbers each (billows, then fine billows)."""
import gzip, os
import numpy as np
N = 64
def worley(seed, c):
    p = np.random.default_rng(seed).uniform(0, 1, (c, c, c, 3)); g = np.arange(N) / N * c; z, y, x = np.meshgrid(g, g, g, indexing='ij'); i, j, k = x.astype(int), y.astype(int), z.astype(int); d = np.full(x.shape, 9.)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for e in (-1, 0, 1): q = p[(k + e) % c, (j + b) % c, (i + a) % c]; d = np.minimum(d, (i + a + q[..., 0] - x) ** 2 + (j + b + q[..., 1] - y) ** 2 + (k + e + q[..., 2] - z) ** 2)
    return 1 - np.clip(np.sqrt(d), 0, 1)
r = worley(1, 4) * .62 + worley(2, 8) * .27 + worley(3, 16) * .11; g = worley(4, 6) * .55 + worley(5, 12) * .3 + worley(6, 20) * .15
f = lambda a: np.uint8(np.clip((a - a.min()) / np.ptp(a), 0, 1) * 255)
out = np.stack([f(r), f(g)], -1).tobytes()
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../Assets/Eden/Resources/Eden/Models/world_vol.bytes'), 'wb').write(gzip.compress(out, 9, mtime=0)); print(len(out))
