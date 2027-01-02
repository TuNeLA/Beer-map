# The Dala horse: carved like the real one. 1. The side is sawn out of a plank (the line SIDE). 2. The edges are rounded with a knife
# (thickness T, rounding r). 3. A slot parts the legs. Out: <name>.npz with points and faces. System python (scikit-image).
# Our own line and our own pattern. Units: 100 = from the floor to the ears. It looks to the right (+x), y = away from the eye.
import sys, os
import numpy as np, cv2
from skimage import measure

# foot, hind leg, belly, front leg, chest, throat, jaw, nose, forehead, ear, mane, back, rump, tail
SIDE = [(8.5, 0), (25.5, 0), (27, 9), (28.5, 18), (32, 26.5), (38, 31.5), (46, 33.5), (54, 32.5), (60, 28.5), (62.5, 20), (63, 9), (62.5, 0), (80, 0), (82, 9), (84.5, 19), (88.5, 30), (92, 41), (92.5, 51), (91, 59.5),
        (90.2, 64.5), (94, 65.5), (99, 63.8), (103.5, 66.2), (104.5, 72), (101.5, 78.5), (96.5, 85.5), (91.5, 91.5), (88.5, 95), (86.8, 100.2), (82.5, 97.6), (77.5, 96), (71.5, 92), (67, 84.5), (63.8, 76.5), (59.5, 70), (52, 66.8), (42, 65.5), (31, 67), (21, 69.5), (12, 68.5), (5.5, 63),
        (1.5, 55), (-1.8, 46.5), (-1, 40), (3.2, 40.5), (4, 32), (4.6, 20), (6.5, 9)]


def smooth_line(pts, n=12):
    p = np.array(pts, float); m = len(p); out = []
    for i in range(m):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % m], p[(i + 2) % m]
        for k in range(n): t = k / n; out.append(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    return np.array(out)


def carve(side=SIDE, res=0.55, r=13.0, T=None, slot=2.7, slot_top=27.0, p=2.3, facet=0.0, seed=3):
    # T = [(x, z, half thickness, reach)]: how thick the wood is at each place
    T = T or [(20, 50, 17.0, 16), (48, 48, 16.0, 18), (76, 46, 16.5, 14), (77, 70, 13.0, 10), (80, 86, 10.5, 9), (92, 78, 9.0, 8), (100, 70, 7.6, 7), (85, 98, 7.0, 5), (16, 10, 15.0, 12), (72, 10, 15.0, 12), (-1, 45, 6.0, 6)]
    L = smooth_line(side); L[L[:, 1] < 2.5, 1] -= 14; x0, x1, z0, z1 = L[:, 0].min() - 4, L[:, 0].max() + 4, -18, L[:, 1].max() + 4; up = 4; s = up / res
    xs = np.arange(x0, x1, res); zs = np.arange(z0, z1, res); ys = np.arange(-20, 20 + res, res)
    im = np.zeros((len(zs) * up, len(xs) * up), np.uint8); cv2.fillPoly(im, [np.round((L - [x0, z0]) * s).astype(np.int32)], 255)
    din = cv2.distanceTransform(im, cv2.DIST_L2, 5); dout = cv2.distanceTransform(255 - im, cv2.DIST_L2, 5); e = cv2.GaussianBlur(cv2.resize(((din - dout) / s).astype(np.float32), (len(xs), len(zs)), interpolation=cv2.INTER_AREA), (0, 0), 0.9 / res)
    X, Z = np.meshgrid(xs, zs); w = np.zeros_like(X); t = np.zeros_like(X)
    for a, b, h, k in T: g = np.exp(-((X - a) ** 2 + (Z - b) ** 2) / (2 * k * k)) + 1e-9; w += g; t += g * h
    t = t / w; rr = np.minimum(r, t * 0.95); Y = np.abs(ys)[:, None, None]; E = np.clip((rr - e) / rr, 0, 3); a = Y / t
    f = (E[None] ** p + a ** p) ** (1 / p) - 1   # < 0 inside
    f = f * 10   # about in units near the skin
    # the slot between the legs, with a round top
    q = np.maximum(Y - slot, 0) ** 2 * 0 + np.where(Z[None] < slot_top, Y - slot - 0.9 * np.clip((6 - Z[None]) / 6, 0, 1), np.hypot(Y, Z[None] - slot_top) - slot); k = 2.2; h = np.clip(0.5 - 0.5 * (-q - f) / k, 0, 1); f = f * h + (-q) * (1 - h) + k * h * (1 - h)
    c = -(Z[None] - 0.0); k = 1.8; h = np.clip(0.5 - 0.5 * (c - f) / k, 0, 1); f = f * h + c * (1 - h) + k * h * (1 - h)   # the floor
    # two ears: a cut in the middle of the ear
    c = 1.9 - Y - 0.55 * (101 - Z[None]) + 0 * X[None]; c = np.where(Z[None] > 92, c, -9.0); k = 1.2; h = np.clip(0.5 - 0.5 * (c - f) / k, 0, 1); f = f * h + c * (1 - h) + k * h * (1 - h)
    if facet:
        g = np.random.default_rng(seed); n = 0
        for _ in range(7): v = g.normal(size=3); v /= np.linalg.norm(v); fr = 0.28 + 0.3 * g.random(); n = n + np.abs(((X[None] * v[0] + Y * v[1] * np.sign(ys)[:, None, None] + Z[None] * v[2]) * fr / np.pi + g.random()) % 2 - 1)
        f = f + facet * (n / 7 - 0.5)
    V, F, _, _ = measure.marching_cubes(f, 0.0, spacing=(res, res, res)); P = np.stack([V[:, 2] + x0, V[:, 0] - 20, V[:, 1] + z0], 1)
    return relax(P, F), F


def relax(P, F, n=6):   # Taubin: takes the steps away, keeps the size
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); m = len(P); deg = np.bincount(E.ravel(), minlength=m)[:, None]
    for i in range(n * 2):
        q = np.zeros_like(P); np.add.at(q, E[:, 0], P[E[:, 1]]); np.add.at(q, E[:, 1], P[E[:, 0]]); P = P + (0.5 if i % 2 == 0 else -0.52) * (q / deg - P)
    return P


def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def toy(P, legs=0.60, head=1.30, fat=1.12, long=0.90):   # a small round toy: short legs, a large head. The paint follows (it uses the old places)
    x, y, z = P.T.copy(); zz = np.linspace(-1, 110, 400); zi = np.r_[0, np.cumsum((legs + (1 - legs) * step(24, 40, (zz[1:] + zz[:-1]) / 2)) * np.diff(zz))] - legs; z1 = np.interp(z, zz, zi)
    w = step(66, 90, z + 0.45 * (x - 60)); k = 1 + (head - 1) * w; px, pz = 72.0, np.interp(66, zz, zi); x1 = px + (x - px) * np.where(x < px, long, 1.0) * k; z1 = pz + (z1 - pz) * k; y1 = y * fat * (1 + 0.10 * w)
    Q = np.stack([x1, y1, z1], 1); s = 100 / Q[:, 2].max(); Q *= s; Q[:, 0] += 51 - (Q[:, 0].max() + Q[:, 0].min()) / 2; return Q


def thick(k): return [(20, 50, 17.0 * k, 16), (48, 48, 16.0 * k, 18), (76, 46, 16.5 * k, 14), (77, 70, 13.0 * k, 10), (80, 86, 10.5 * k, 9), (92, 78, 9.0 * k, 8), (100, 70, 7.6 * k, 7), (85, 98, 7.0 * k, 5), (16, 10, 15.0 * k, 12), (72, 10, 15.0 * k, 12), (-1, 45, 6.0 * k, 6)]


if __name__ == "__main__":
    out = sys.argv[1]
    for n in sys.argv[2:] or ["0", "4", "7", "10"]:
        if n == "0": P, F = carve(); Q = P
        if n == "4": Q, F = carve(); P = toy(Q)
        if n == "A": P, F = carve(facet=1.1, seed=5); Q = P   # the natural one, a little uneven as by hand
        if n == "B": Q, F = carve(facet=1.1, seed=5); P = toy(Q, 0.68, 1.24, 1.10, 0.92)   # the toy
        if n == "7": P, F = carve(T=thick(1.18), r=22, p=2.0, slot=1.6); Q = P
        if n == "10": P, F = carve(facet=5.0, r=11, p=3.2); Q = P
        np.savez(out + "/horse" + n + ".npz", V=P, F=F, S=Q); print(n, P.shape, P.min(0).round(1), P.max(0).round(1), flush=True)
