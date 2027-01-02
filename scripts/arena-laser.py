#!/usr/bin/env python3
"""The true shape of an arena, as a small table of numbers (lane arena, 2 Jan 2027, owner I-200).
Runs ONLY on the owner's computer: the raw Lantmäteriet files stay there. It reads the house file (GeoPackage in a zip) and the laser
files (COPC LAZ) round each arena of ARENAS and prints JSON: the outlines of the big houses there (metres from the middle of the arena,
0.1 m) and, inside them, the height of the roof over the ground as one middle value for each cell of 3 x 3 m (decimetres).
No laser point, no house id, no address and no name comes out. Source line: "Laserdata Nedladdning, skog" and "Byggnad" (c) Lantmäteriet, CC BY 4.0.
  python3 arena-laser.py <folder with hus/ and laser/> > arena-laser.json      (needs: pip install numpy laspy lazrs)"""
import glob, json, os, sqlite3, struct, sys, tempfile, zipfile
import numpy as np

# name, east, north (SWEREF 99 TM, EPSG:3006) of the middle, kommun code of the house file
ARENAS = [("hitachi", 511591.5, 6668268.5, "2085"), ("tegera", 499257.2, 6733271.1, "2029")]
R, CELL, BIG = 130.0, 3.0, 400.0      # look this far (m); cell (m); only houses over this size get a height table (m2)


def polys(b):
    """GeoPackage geometry -> outer rings [[(x, y), ...]]"""
    if not b or b[:2] != b"GP":
        return []
    env = (b[3] >> 1) & 7
    p, out = 8 + {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}.get(env, 0), []

    def geom(p):
        e = "<" if b[p] == 1 else ">"
        t = struct.unpack_from(e + "I", b, p + 1)[0]
        p += 5
        if t & 0x20000000:
            p += 4
        dim = 2 + (1 if t & 0x80000000 or (t % 10000) // 1000 in (1, 3) else 0) + (1 if t & 0x40000000 or (t % 10000) // 1000 in (2, 3) else 0)
        k = (t & 0xFFFF) % 1000
        n = struct.unpack_from(e + "I", b, p)[0]
        p += 4
        if k == 3:
            for i in range(n):
                m = struct.unpack_from(e + "I", b, p)[0]
                p += 4
                a = np.frombuffer(b, dtype=e + "f8", count=m * dim, offset=p).reshape(m, dim)[:, :2]
                p += 8 * m * dim
                if i == 0:
                    out.append(a.copy())
            return p
        if k in (6, 7):
            for _ in range(n):
                p = geom(p)
            return p
        raise ValueError("geometry type %d" % t)
    try:
        geom(p)
    except Exception as x:
        print("skip a shape:", x, file=sys.stderr)
    return out


def area(r):
    x, y = r[:, 0], r[:, 1]
    return abs(np.dot(x[:-1], y[1:]) - np.dot(x[1:], y[:-1])) / 2


def inside(px, py, r):
    hit = np.zeros(len(px), bool)
    for (x1, y1), (x2, y2) in zip(r[:-1], r[1:]):
        if y1 == y2:
            continue
        c = (y1 > py) != (y2 > py)
        hit ^= c & (px < (x2 - x1) * (py - y1) / (y2 - y1) + x1)
    return hit


def houses(root, code, e, n):
    """the outlines within R of the middle, metres from it, the big ones first"""
    z = [f for f in glob.glob(os.path.join(root, "**", "*"), recursive=True) if code in os.path.basename(f) and f.lower().endswith((".zip", ".gpkg"))]
    if not z:
        return []
    out = []
    with tempfile.TemporaryDirectory() as tmp:
        f = z[0]
        if f.lower().endswith(".zip"):
            with zipfile.ZipFile(f) as a:
                g = [m for m in a.namelist() if m.lower().endswith(".gpkg")]
                if not g:
                    return []
                f = os.path.join(tmp, "h.gpkg")
                with a.open(g[0]) as s, open(f, "wb") as d:
                    while True:
                        k = s.read(1 << 22)
                        if not k:
                            break
                        d.write(k)
        db = sqlite3.connect("file:%s?mode=ro" % f, uri=True)
        for t, c in db.execute("SELECT table_name, column_name FROM gpkg_geometry_columns").fetchall():
            if not t.lower().endswith("byggnad"):
                continue
            for (b,) in db.execute('SELECT "%s" FROM "%s"' % (c.replace('"', '""'), t.replace('"', '""'))):
                for r in polys(b):
                    m = r.mean(0)
                    if abs(m[0] - e) < R and abs(m[1] - n) < R and area(r) >= 12:
                        out.append(r - [e, n])
        db.close()
    return sorted(out, key=lambda r: -area(r))


def laser(root, e, n):
    """x, y, z, class of the laser points in the square round the middle (kept in memory only)"""
    import laspy
    X = []
    for f in sorted(glob.glob(os.path.join(root, "**", "*.la[sz]"), recursive=True)):
        with laspy.open(f) as s:
            h = s.header
            if h.x_max < e - R or h.x_min > e + R or h.y_max < n - R or h.y_min > n + R:
                continue
            for c in s.chunk_iterator(2_000_000):
                x, y = np.asarray(c.x), np.asarray(c.y)
                k = (np.abs(x - e) < R) & (np.abs(y - n) < R)
                if k.any():
                    X.append(np.column_stack([x[k] - e, y[k] - n, np.asarray(c.z)[k], np.asarray(c.classification)[k]]))
    return np.concatenate(X) if X else np.zeros((0, 4))


def main(root):
    res = {"cell": CELL, "unit": "decimetres over the ground, -1 = no value", "arenas": {}}
    for name, e, n, code in ARENAS:
        H, P = houses(root, code, e, n), laser(root, e, n)
        ground = P[P[:, 3] == 2]
        o = {"points_used": int(len(P)), "houses": []}
        for r in H[:14]:
            x0, y0 = np.floor(r.min(0) / CELL) * CELL
            x1, y1 = np.ceil(r.max(0) / CELL) * CELL
            q = {"m2": round(float(area(r))), "ring": [[round(float(a), 1), round(float(b), 1)] for a, b in r]}
            if len(P) and area(r) >= BIG:
                near = ground[(ground[:, 0] > x0 - 8) & (ground[:, 0] < x1 + 8) & (ground[:, 1] > y0 - 8) & (ground[:, 1] < y1 + 8)]
                near = near[~inside(near[:, 0], near[:, 1], r)]
                g0 = float(np.percentile(near[:, 2], 30)) if len(near) else float("nan")
                up = P[(P[:, 3] != 2) & (P[:, 3] != 7) & (P[:, 3] != 18)]
                up = up[inside(up[:, 0], up[:, 1], r)]
                ix, iy = ((up[:, 0] - x0) // CELL).astype(int), ((up[:, 1] - y0) // CELL).astype(int)
                nx, ny = int(round((x1 - x0) / CELL)), int(round((y1 - y0) / CELL))
                T = []
                for j in range(ny - 1, -1, -1):      # north first, as on a map
                    row = []
                    for i in range(nx):
                        v = up[(ix == i) & (iy == j), 2]
                        row.append(int(round((float(np.median(v)) - g0) * 10)) if len(v) >= 3 else -1)
                    T.append(row)
                q.update({"x0": float(x0), "y1": float(y1), "h": T})
            o["houses"].append(q)
        res["arenas"][name] = o
    json.dump(res, sys.stdout, separators=(",", ":"))
    print()


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ".")
