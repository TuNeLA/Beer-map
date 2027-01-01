#!/usr/bin/env python3
"""PintsNow: every real tree of a town. Two open rasters -> a list of tree tops = the input of scripts/trees.mjs.

Step 1 of 2. Owner 1 Jan 2027: "make sure that the buildings are the best" (the trees stand between the houses).
The rasters stay outside git. Only the packed tiles (docs/trees, made by step 2) go in.

Input (both in EPSG:3006, metres; a .npz with a = the grid, x0 / y0 = its north-west corner, px = cell size, or a GeoTIFF with rasterio):
  --height  tree height, 1 m cells, decimetres. Boverket, "Nationell kartlaggning av tradtackning i storre tatorter" (198 towns over
            5 000 people, flown 2018-2021; Ludvika 11 June 2020). Free to use, credit Boverket.
            https://webbplatsfiler.boverket.se/dokument/Tradtackning.zip (7.8 GB): read only the member of your county as a
            stream (curl -r <offset>, zlib raw) and keep your window. Dalarna = 351 MB packed.
  --cover   land cover, 10 m cells, class codes. NMD2023 Basskikt v2.2, Naturvardsverket, CC0.
            https://geodata.naturvardsverket.se/nedladdning/marktacke/NMD2023/Basskikt_v2_x/NMD2023_basskikt_v2_2.zip
  --forest  (optional) object height, 10 m cells, classes in metres (upper edge 10 15 20 25 30 45). NMD2023 Tillaggsskikt Objekthojd 5-45 m v1.2,
            Naturvardsverket, CC0. The tree map ends at the edge of the town. Without this the forest stops there like a wall: with it, a
            ring of --ring metres gets one tree for about every second cell of real forest (real height class, place +-4 m).
Output: { src, fields, trees: [[lng, lat, height_m, kind, crown_radius_m], ...] }, sorted from the middle of the town out.
  kind: s spruce, p pine, b birch, l other leaf tree. It is the real forest type where the land cover map has one. Elsewhere (streets,
  gardens, mixed forest) it is a steady guess from what grows within about 50 m; a tree at a road is mostly a leaf tree.
How a tree is found: the highest cell in a window that grows with the height (a tall tree has a wide crown). The crown ends where the
height falls under 55 % of the top, or where the next crown begins (middle value of 16 directions).
Use:  python3 scripts/trees-tops.py --height h.npz --cover nmd.npz --centre 15.18679,60.14997 --out trees.json
Needs numpy, scipy, pyproj (+ rasterio for a GeoTIFF). Next step: node scripts/trees.mjs trees.json --town ludvika"""
import argparse, json
import numpy as np
from pyproj import Transformer
from scipy import ndimage as nd
from scipy.spatial import cKDTree

PINE, SPRUCE, BIRCH, LEAF = 0, 1, 2, 3
# NMD class -> share of [pine, spruce, birch, other leaf]. 11x = dry ground, 12x = wet ground.
NMD = {1: [1, 0, 0, 0], 2: [0, 1, 0, 0], 3: [.5, .5, 0, 0], 4: [.2, .3, .4, .1], 5: [0, 0, .8, .2], 6: [0, 0, .1, .9], 7: [0, 0, .5, .5]}
SURE = {1, 2, 5, 6}


def grid(path):
    if path.endswith(".npz"):
        z = np.load(path)
        return z["a"], float(z["x0"]), float(z["y0"]), float(z["px"]) if "px" in z.files else 1.0
    import rasterio
    with rasterio.open(path) as d:
        return d.read(1), d.transform.c, d.transform.f, d.transform.a


def noise(x, y, size, seed):
    """a steady number 0-1 for each block of `size` metres: the same tree always gets the same answer"""
    v = np.sin(np.floor(x / size) * 12.9898 + np.floor(y / size) * 78.233 + seed) * 43758.5453
    return v - np.floor(v)


def tops(a):
    s = nd.gaussian_filter(a, 1.0)
    out = np.zeros(a.shape, bool)
    for lo, hi, r in ((3, 8, 2), (8, 15, 3), (15, 22, 4), (22, 60, 5)):
        yy, xx = np.ogrid[-r:r + 1, -r:r + 1]
        m = nd.maximum_filter(s, footprint=(xx * xx + yy * yy) <= r * r + 1)
        out |= (s == m) & (s >= lo) & (s < hi) & (a >= 3)
    return np.nonzero(out)


def crowns(a, r, c, h):
    A, ends = np.pad(a, 12), np.zeros((len(h), 16), np.float32)
    for k in range(16):
        dx, dy = np.cos(k * np.pi / 8), np.sin(k * np.pi / 8)
        prev, alive, end = h.copy(), np.ones(len(h), bool), np.full(len(h), 9.0, np.float32)
        for s in range(1, 10):
            v = A[np.round(r + 12 + dy * s).astype(int), np.round(c + 12 + dx * s).astype(int)]
            stop = alive & ((v < 0.55 * h) | (v > prev + 0.4))
            end[stop] = s - 0.5
            alive &= ~stop
            prev = np.where(alive, np.minimum(prev, v), prev)
        ends[:, k] = end
    return np.median(ends, axis=1)


def kinds(B, bx, by, px, X, Y):
    shares = np.zeros(B.shape + (4,), np.float32)
    for code in np.unique(B):
        k = int(code) % 10
        if 111 <= code <= 127 and k in NMD:
            shares[B == code] = NMD[k]
    near = np.stack([nd.gaussian_filter(shares[..., i], 2.5) for i in range(4)], axis=-1)   # what grows within about 50 m
    ri = np.clip(((by - Y) // px).astype(int), 0, B.shape[0] - 1)
    ci = np.clip(((X - bx) // px).astype(int), 0, B.shape[1] - 1)
    code = B[ri, ci].astype(int)
    p = near[ri, ci] + np.array([.04, .04, .12, .12])
    p[np.isin(code, (51, 52, 53))] += np.array([0, 0, .25, .5])                             # a house plot, a car park, a road: leaf trees
    own = shares[ri, ci]
    sure = np.array([111 <= q <= 127 and q % 10 in SURE for q in code])
    forest = (code >= 111) & (code <= 127)
    p = np.where(sure[:, None], own + 1e-6, np.where(forest[:, None], own + 0.3 * p, p))
    p = np.cumsum(p / p.sum(1, keepdims=True), axis=1)
    q = np.where(noise(X, Y, 1, 3.1) < 0.45, noise(X, Y, 1, 7.7), noise(X, Y, 45, 1.3))     # neighbours often have the same kind
    k = (q[:, None] > p).sum(1).clip(0, 3)
    guess = np.nonzero(~sure)[0]                                                            # a guess follows its neighbours: a row along a street is one kind
    P = np.column_stack([X, Y])[guess]
    _, nb = cKDTree(P).query(P, k=7, distance_upper_bound=20)
    votes = np.zeros((len(guess), 4))
    for j in range(7):
        ok = nb[:, j] < len(guess)
        votes[np.nonzero(ok)[0], k[guess][nb[ok, j]]] += 1.0 if j else 1.2
    k[guess] = votes.argmax(1)
    return k, code


def forest_ring(F, fx, fy, fpx, cover, X, Y, ring):
    """real forest outside the tree map: x, y, height, kind, crown"""
    B, bx, by, bpx = cover
    r, c = np.nonzero((F >= 10) & (F <= 45))
    x, y = fx + (c + .5) * fpx, fy - (r + .5) * fpx
    near = (x > X.min() - ring) & (x < X.max() + ring) & (y > Y.min() - ring) & (y < Y.max() + ring)
    r, c, x, y = r[near], c[near], x[near], y[near]
    d, _ = cKDTree(np.column_stack([X, Y])).query(np.column_stack([x, y]))
    ri, ci = ((by - y) // bpx).astype(int), ((x - bx) // bpx).astype(int)
    ok = (d > 16) & (d < ring) & (ri >= 0) & (ci >= 0) & (ri < B.shape[0]) & (ci < B.shape[1]) & (noise(x, y, 1, 5.5) < 0.55)
    ok[ok] = (B[ri[ok], ci[ok]] >= 111) & (B[ri[ok], ci[ok]] <= 127)
    # inside the tree map the tree map is right (also where it has no tree): its area = the trees, with every gap under 300 m closed
    T = np.zeros(B.shape, bool)
    T[((by - Y) // bpx).astype(int).clip(0, B.shape[0] - 1), ((X - bx) // bpx).astype(int).clip(0, B.shape[1] - 1)] = True
    area = nd.distance_transform_edt(nd.distance_transform_edt(~T) <= 15) > 15
    ok[ok] = ~area[ri[ok], ci[ok]]
    r, c, x, y = r[ok], c[ok], x[ok], y[ok]
    mid = {10: 7.5, 15: 12, 20: 16.5, 25: 21, 30: 25, 45: 29}
    h = np.array([mid[int(v)] for v in F[r, c]]) * (0.92 + 0.16 * noise(x, y, 1, 2.2))
    x, y = x + (noise(x, y, 1, 8.8) - .5) * 8, y + (noise(x, y, 1, 9.9) - .5) * 8
    return x, y, h, kinds(B, bx, by, bpx, x, y)[0], np.clip(h * .2, 2.4, 4.5)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--height", required=True), ap.add_argument("--cover", required=True)
    ap.add_argument("--centre", required=True, help="lng,lat"), ap.add_argument("--out", required=True)
    ap.add_argument("--forest"), ap.add_argument("--ring", type=float, default=700)
    o = ap.parse_args()
    a, x0, y0, px = grid(o.height)
    a = a.astype(np.float32) / 10
    r, c = tops(a)
    h = nd.maximum_filter(a, size=3)[r, c]
    X, Y, crown = x0 + (c + .5) * px, y0 - (r + .5) * px, crowns(a, r, c, h) * px
    B, bx, by, bpx = grid(o.cover)
    k, code = kinds(B, bx, by, bpx, X, Y)
    keep = ~np.isin(code, (61, 62))                                                        # on water: a boat, a mast
    X, Y, h, k, crown = X[keep], Y[keep], h[keep], k[keep], crown[keep]
    if o.forest:
        more = forest_ring(*grid(o.forest), (B, bx, by, bpx), X, Y, o.ring)
        print(len(more[0]), "trees in the ring of forest outside the tree map")
        X, Y, h, k, crown = (np.concatenate(p) for p in zip((X, Y, h, k, crown), more))
    cx, cy = Transformer.from_crs(4326, 3006, always_xy=True).transform(*map(float, o.centre.split(",")))
    order = np.argsort(np.hypot(X - cx, Y - cy), kind="stable")
    lng, lat = Transformer.from_crs(3006, 4326, always_xy=True).transform(X, Y)
    rows = [[round(float(lng[i]), 6), round(float(lat[i]), 6), round(float(h[i]), 1), "psbl"[k[i]], round(float(crown[i]), 1)] for i in order]
    json.dump({"src": "Boverket tradtackning (1 m) + NMD2023 Basskikt (Naturvardsverket, CC0)", "fields": ["lng", "lat", "height_m", "kind s p b l", "crown_radius_m"],
               "trees": rows}, open(o.out, "w"), separators=(",", ":"))
    print(len(rows), "trees", {q: sum(1 for t in rows if t[3] == q) for q in "spbl"}, "median height", float(np.median(h)), "crown", float(np.median(crown)))


if __name__ == "__main__":
    main()
