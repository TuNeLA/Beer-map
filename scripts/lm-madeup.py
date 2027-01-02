#!/usr/bin/env python3
"""PintsNow: a MADE-UP town with a known answer, to test scripts/lm-laser.py and scripts/lm-sweden.mjs without any real file.

Writes DIR/hus/byggnad_kn9999.zip (a GeoPackage like Lantmäteriet's), DIR/laser/y99z999-<N>_<E>_25.copc.laz (LAZ with the same kind of
points) and DIR/truth.json: for each house the outline, the true eaves, ridge, kind of roof and direction.
Usage: python3 scripts/lm-madeup.py DIR [--seed 1] [--density 2.6] [--half 1]      (needs numpy, laspy, lazrs; only for tests)
"""
import argparse
import json
import math
import os
import sqlite3
import struct
import zipfile

import numpy as np

N0, E0 = 6667500, 510000          # the tile 66675_5100
KINDS = ["gable", "gable", "gable", "gable", "hip", "half", "shed", "flat", "mansard", "cross"]


def rect(cx, cy, a, b, ang, grow=0.0):
    c, s = math.cos(ang), math.sin(ang)
    return [(cx + (u * (a + grow)) * c - (v * (b + grow)) * s, cy + (u * (a + grow)) * s + (v * (b + grow)) * c) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]


def roof_z(B, u, v):
    """height of the roof of one block above its ground, for local points u (along), v (across)"""
    a, b, e, t, k = B["a"], B["b"], B["e"], B["t"], B["kind"]
    if k == "flat":
        return np.full(u.shape, e)
    if k == "shed":
        return e + (t - e) * (v + b) / (2 * b)
    au, av = np.abs(u), np.abs(v)
    if k == "pyr":
        return t - np.maximum(au / a, av / b) * (t - e)
    if k == "mansard":
        kn, zk = 0.62 * b, e + (t - e) * 0.7
        return np.where(av > kn, zk - (av - kn) / (b - kn) * (zk - e), t - av / kn * (t - zk))
    q = av / b
    if k == "hip":
        c = min(a, b * B.get("hip", 1.0)); q = np.maximum(q, (au - (a - c)) / c)
    if k == "half":
        c = b * 0.45; q = np.maximum(q, (au - (a - c)) / c * 0.45)
    return t - q * (t - e)


def make(rng, half):
    """houses on streets, 30 m apart; each: {id, parts: [{ring, typ, and}], blocks: [...], kind, ...}"""
    H = []; hid = 0
    size = 1250 if half else 2400
    for gx in range(60, size, 42):
        for gy in range(60, size, 42):
            if rng.random() < 0.25 or (890 < gx < 1070 and 890 < gy < 1060):
                continue
            zone = (gx // 420 + gy // 420) % 4
            ang = math.radians([12, 33, -20, 58][zone]) + (rng.choice([0, math.pi / 2])) + rng.normal(0, 0.01)
            cx, cy = gx + rng.uniform(-3, 3), gy + rng.uniform(-3, 3)
            k = KINDS[rng.integers(len(KINDS))]; r = rng.random()
            typ, use = "Bostad", "Småhus friliggande"
            if r < 0.18:      # garage or shed
                a, b = rng.uniform(2.5, 4.5), rng.uniform(2.0, 3.0); a = max(a, b + 0.4); e = rng.uniform(2.1, 2.6); k = ["gable", "flat", "shed"][rng.integers(3)]; slope = math.radians(rng.uniform(14, 28)); typ, use = "Komplementbyggnad", "Komplementbyggnad med okänt ändamål"
            elif r < 0.82:    # villa
                a, b = rng.uniform(5, 8), rng.uniform(3.4, 4.9); a = max(a, b + 0.8); e = rng.uniform(2.8, 6); slope = math.radians(rng.uniform(22, 45))
            else:             # flats, hall
                a, b = rng.uniform(13, 18), rng.uniform(5.5, 8); e = rng.uniform(8, 20); slope = math.radians(rng.uniform(16, 30)); use = "Flerfamiljshus"
                k = ["gable", "flat", "hip", "flat"][rng.integers(4)]
            t = e if k == "flat" else e + (2 * b if k == "shed" else b) * math.tan(slope * (0.4 if k == "shed" else 1))
            if k == "mansard":
                t = e + b * 0.95
            blocks = [dict(cx=cx, cy=cy, ang=ang, a=a, b=b, e=e, t=t, kind=k if k != "cross" else "gable", hip=float(rng.choice([0.7, 1.0, 1.3])))]
            parts = [dict(ring=rect(cx, cy, a, b, ang), typ=typ, use=use)]; label = k
            if k == "cross" and a > 5 and r >= 0.18:      # L-shaped house: a second wing with its own ridge, one outline
                w = b * rng.uniform(0.75, 1.0); L = b + rng.uniform(3.5, 6); u0 = a - w; c, s = math.cos(ang), math.sin(ang)
                # wing: centre line at u0, from v = -b to v = L
                mv = (L - b) / 2; wx, wy = cx + u0 * c - mv * s, cy + u0 * s + mv * c
                blocks.append(dict(cx=wx, cy=wy, ang=ang + math.pi / 2, a=(L + b) / 2, b=w, e=e, t=e + w * math.tan(slope), kind="gable"))
                loc = [(-a, -b), (a, -b), (a, L), (a - 2 * w, L), (a - 2 * w, b), (-a, b)]
                parts = [dict(ring=[(cx + u * c - v * s, cy + u * s + v * c) for u, v in loc], typ=typ, use=use)]
            elif k == "cross":
                label = "gable"
            elif r > 0.94 and a > 12:                      # one house stored as 4 parts side by side, one roof
                n = 4; c, s = math.cos(ang), math.sin(ang); parts = []
                for i in range(n):
                    um = -a + (i + 0.5) * 2 * a / n; parts.append(dict(ring=rect(cx + um * c, cy + um * s, a / n, b, ang), typ=typ, use=use))
            H.append(dict(id=hid, kind=label, parts=parts, blocks=blocks, e=e, t=max(x["t"] for x in blocks), new=bool(rng.random() < 0.03), off=[float(rng.normal(0, 0.25)), float(rng.normal(0, 0.25))])); hid += 1
    # a mall with two levels in ONE outline, and a church with a tower of its own
    H.append(dict(id=hid, kind="levels", parts=[dict(ring=rect(620, 20, 45, 16, 0.0), typ="Verksamhet", use="Handel")], blocks=[dict(cx=605, cy=20, ang=0, a=30, b=16, e=7, t=7, kind="flat"), dict(cx=650, cy=20, ang=0, a=15, b=16, e=14, t=14, kind="flat")], e=7, t=14, new=False, off=[0, 0])); hid += 1
    H.append(dict(id=hid, kind="gable", parts=[dict(ring=rect(720, 22, 16, 7, 0.2), typ="Samhällsfunktion", use="Samfund")], blocks=[dict(cx=720, cy=22, ang=0.2, a=16, b=7, e=9, t=18, kind="gable")], e=9, t=18, new=False, off=[0, 0])); hid += 1
    # a church whose tower stands inside the same outline, and a school with a large tree over its roof
    H.append(dict(id=hid, kind="tower", parts=[dict(ring=rect(820, 22, 18, 6, 0.1), typ="Samhällsfunktion", use="Samfund")], blocks=[dict(cx=820, cy=22, ang=0.1, a=18, b=6, e=8, t=15, kind="gable"), dict(cx=820 - 14 * math.cos(0.1), cy=22 - 14 * math.sin(0.1), ang=0.1, a=4, b=4, e=24, t=36, kind="pyr")], e=8, t=36, new=False, off=[0, 0])); hid += 1
    H.append(dict(id=hid, kind="school", parts=[dict(ring=rect(920, 22, 20, 7, 0.0), typ="Samhällsfunktion", use="Skola")], blocks=[dict(cx=920, cy=22, ang=0, a=20, b=7, e=7, t=7, kind="flat")], e=7, t=7, new=False, off=[0, 0], tree=[926, 24, 5, 19])); hid += 1
    # a shopping centre in ONE outline: low in the middle, high along two sides (one of them with a gable roof), a middle part at the corner
    a = 0.3; c, s = math.cos(a), math.sin(a); at = lambda u, v: (980 + u * c - v * s, 970 + u * s + v * c); B = lambda u, v, l, w, e, t, k, turn=0: dict(cx=at(u, v)[0], cy=at(u, v)[1], ang=a + turn, a=l / 2, b=w / 2, e=e, t=t, kind=k)
    H.append(dict(id=hid, kind="mall", parts=[dict(ring=rect(980, 970, 50, 40, a), typ="Verksamhet", use="Handel")], blocks=[B(0, 0, 100, 80, 5, 5, "flat"), B(-37.5, 0, 80, 25, 15, 18, "gable", math.pi / 2), B(0, 30, 100, 20, 14, 14, "flat"), B(35, -30, 30, 20, 9, 9, "flat")], e=5, t=18, new=False, off=[0, 0]))
    return H


def ground(x, y):
    return 180 + 0.012 * x + 3 * np.sin(x / 210) * np.cos(y / 170)


def points(rng, H, density, half):
    """x, y, z, class, return number, number of returns"""
    size = 1300 if half else 2500
    n = int(size * size * density); x = rng.uniform(0, size, n); y = rng.uniform(0, size, n)
    z = ground(x, y); cls = np.full(n, 2, np.uint8); rn = np.ones(n, np.uint8); nr = np.ones(n, np.uint8)
    order = np.argsort((y // 20).astype(int) * 200 + (x // 20).astype(int), kind="stable"); cell = ((y // 20).astype(int) * 200 + (x // 20).astype(int))[order]
    at = np.searchsorted(cell, np.arange(200 * 200 + 1))

    def around(cx, cy, r):
        out = []
        for j in range(int((cy - r) // 20), int((cy + r) // 20) + 1):
            for i in range(int((cx - r) // 20), int((cx + r) // 20) + 1):
                if 0 <= i < 200 and 0 <= j < 200:
                    out.append(order[at[j * 200 + i]:at[j * 200 + i + 1]])
        return np.concatenate(out) if out else np.zeros(0, int)
    for h in H:
        if h["new"]:
            continue
        g = float(ground(np.array([h["blocks"][0]["cx"]]), np.array([h["blocks"][0]["cy"]]))[0])
        best = {}
        for B in h["blocks"]:
            ix = around(B["cx"], B["cy"], math.hypot(B["a"], B["b"]) + 1); c, s = math.cos(B["ang"]), math.sin(B["ang"]); ox, oy = h["off"]
            dx, dy = x[ix] - B["cx"] - ox, y[ix] - B["cy"] - oy; u, v = dx * c + dy * s, -dx * s + dy * c; oh = 0.35 if B["kind"] != "flat" else 0.05
            m = (np.abs(u) <= B["a"] + oh) & (np.abs(v) <= B["b"] + oh); zz = g + roof_z(B, u[m], v[m])
            for i, zi in zip(ix[m], zz):
                best[i] = max(best.get(i, -1e9), zi)
        if best:
            ii = np.fromiter(best.keys(), int); z[ii] = np.fromiter(best.values(), float); cls[ii] = 1
            if rng.random() < 0.4:                      # a chimney
                B = h["blocks"][0]; m = (np.abs(x[ii] - B["cx"]) < 0.5) & (np.abs(y[ii] - B["cy"]) < 0.5); z[ii[m]] += 1.4
    extra = []; fixed = [h["tree"] for h in H if h.get("tree")]
    for _ in range(int(len(H) * 0.7) + len(fixed)):    # trees, also over the roofs
        h = H[rng.integers(len(H))]; B = h["blocks"][0]; ang = rng.uniform(0, 6.28); d = math.hypot(B["a"], B["b"]) * rng.uniform(0.75, 1.5); tx, ty, r, th = B["cx"] + d * math.cos(ang), B["cy"] + d * math.sin(ang), rng.uniform(1.5, 3.5), rng.uniform(6, 16)
        if fixed:
            tx, ty, r, th = fixed.pop()
        ix = around(tx, ty, r); dd = np.hypot(x[ix] - tx, y[ix] - ty); ix = ix[(dd < r) & (rng.random(len(ix)) < 0.7)]
        top = ground(x[ix], y[ix]) + th * (1 - 0.5 * np.hypot(x[ix] - tx, y[ix] - ty) / r) - rng.uniform(0, 3, len(ix)); low = z[ix].copy(); lc = cls[ix].copy(); m = top > low + 2
        ix, top, low, lc = ix[m], top[m], low[m], lc[m]; z[ix] = top; cls[ix] = 1; nr[ix] = 2
        extra.append(np.stack([x[ix], y[ix], low, lc, np.full(len(ix), 2), np.full(len(ix), 2)], 1))
    P = np.concatenate([np.stack([x, y, z, cls, rn, nr], 1)] + extra); P[:, 2] += rng.normal(0, 0.06, len(P)); P[:, :2] += rng.normal(0, 0.12, (len(P), 2))
    return P[(P[:, 0] >= 0) & (P[:, 0] < 2500) & (P[:, 1] >= 0) & (P[:, 1] < 2500)]


def gpkg(path, H):
    db = sqlite3.connect(path)
    db.executescript("""PRAGMA application_id = 1196444487;
      CREATE TABLE gpkg_spatial_ref_sys (srs_name TEXT, srs_id INTEGER PRIMARY KEY, organization TEXT, organization_coordsys_id INTEGER, definition TEXT, description TEXT);
      INSERT INTO gpkg_spatial_ref_sys VALUES ('SWEREF99 TM', 3006, 'EPSG', 3006, 'x', NULL);
      CREATE TABLE gpkg_geometry_columns (table_name TEXT, column_name TEXT, geometry_type_name TEXT, srs_id INTEGER, z TINYINT, m TINYINT);
      INSERT INTO gpkg_geometry_columns VALUES ('byggnad', 'geometri', 'POLYGON', 3006, 0, 0);
      CREATE TABLE byggnad (fid INTEGER PRIMARY KEY, geometri BLOB, objektidentitet TEXT, objekttypnr INTEGER, objekttyp TEXT, byggnadsnamn1 TEXT, andamal1 TEXT);""")
    for h in H:
        for p in h["parts"]:
            r = p["ring"] + [p["ring"][0]]
            b = b"GP\x00\x01" + struct.pack("<i", 3006) + struct.pack("<BIII", 1, 3, 1, len(r)) + b"".join(struct.pack("<dd", E0 + x, N0 + y) for x, y in r)
            db.execute("INSERT INTO byggnad (geometri, objektidentitet, objekttypnr, objekttyp, byggnadsnamn1, andamal1) VALUES (?,?,?,?,?,?)", (b, "SECRET-ID", 0, p["typ"], "SECRET NAME", p["typ"] + ";" + p["use"]))
    db.commit(); db.close()


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("dir"); ap.add_argument("--seed", type=int, default=1); ap.add_argument("--density", type=float, default=2.6); ap.add_argument("--half", type=int, default=1)
    a = ap.parse_args(); rng = np.random.default_rng(a.seed); import laspy
    for d in ("hus", "laser"):
        os.makedirs(os.path.join(a.dir, d), exist_ok=True)
    H = make(rng, a.half); g = os.path.join(a.dir, "byggnad_kn9999.gpkg")
    if os.path.exists(g):
        os.remove(g)
    gpkg(g, H)
    with zipfile.ZipFile(os.path.join(a.dir, "hus", "byggnad_kn9999.zip"), "w", zipfile.ZIP_DEFLATED) as z:
        z.write(g, "byggnad_kn9999.gpkg")
    os.remove(g); P = points(rng, H, a.density, a.half)
    hd = laspy.LasHeader(point_format=6, version="1.4"); hd.scales = [0.001, 0.001, 0.001]; hd.offsets = [E0, N0, 0]
    las = laspy.LasData(hd); las.x = P[:, 0] + E0; las.y = P[:, 1] + N0; las.z = P[:, 2]; las.classification = P[:, 3].astype(np.uint8); las.return_number = P[:, 4].astype(np.uint8); las.number_of_returns = P[:, 5].astype(np.uint8)
    las.write(os.path.join(a.dir, "laser", "y99z999-%d_%d_25.copc.laz" % (N0 // 100, E0 // 100)))
    json.dump([dict(h, parts=[p["ring"] for p in h["parts"]]) for h in H], open(os.path.join(a.dir, "truth.json"), "w"))
    print("made-up town: %d houses, %d points" % (len(H), len(P)))


if __name__ == "__main__":
    main()
