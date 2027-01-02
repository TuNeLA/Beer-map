#!/usr/bin/env python3
"""PintsNow: Lantmäteriet laser files ("Laserdata Nedladdning, skog", COPC LAZ, 2.5 x 2.5 km, CC BY 4.0) -> one SMALL file for each tile.

Runs ONLY on the owner's own computer (promise to Lantmäteriet, 15 Nov 2026: raw files stay there). The small files hold points
too, so they stay there as well. What leaves the computer are the map tiles of scripts/lm-sweden.mjs (outline, height, roof shape).

Why a small file and not the finished roofs: a laser file is about 90 MB, all of Sweden's towns are 97 GB. Here each file is read
ONE time. We keep only the points that lie on houses, and the height of the ground near them (about 2-5 MB for a tile). Then the
laser file can be deleted, and the roofs (scripts/lm-rooffit.mjs) can be made again and again in minutes, without it.

Input:  --laser DIR  *.copc.laz with the name of Lantmäteriet: y21d013-66675_5100_25.copc.laz = north 6667500, east 510000, 2500 m
        --parts DIR  <N>_<E>/<kommun>.bin from "node lm-sweden.mjs split": the outlines of the houses in that tile
        --list FILE  rows [[N/100, E/100], path, bytes, bars, places, date, density]: a file is used only when its size is right
Output: --out DIR    <N>_<E>.pnl  = b"PNL1", u32 length of the JSON header, header, then zlib blocks (lengths in the header):
        counts u32 for each 20 m cell (row by row from the south-west), x and y u8 (8 cm steps in the cell), z lo + z hi u8 (5 cm
        steps above the ground), flag u8 (1 = last echo, 2 = more than one echo, 4 = ground class), ground u16 (500 x 500 cells of
        5 m, cm above header.z0, 65535 = not near a house).
Usage:  python3 lm-laser.py --laser L --parts P --out O [--list roofs.json] [--jobs 2] [--only 66675_5100,...] [--first ...] [--watch 600] [--again]
        --seconds 160: start no tile that could not be ready in this time (exit code 3 = run me again)
        --watch S: when everything is done, look for new files every 20 s, and stop after S seconds without a new one.
Needs:  numpy, laspy, lazrs, pillow. About 20 s and 500 MB for a tile on one CPU.
"""
import argparse
import json
import os
import re
import struct
import sys
import time
import zlib
from multiprocessing import Pool

import numpy as np

SIZE = 2500          # metres, one laser tile
CELL = 20            # metres, one cell of the point index
NC = SIZE // CELL    # 125
MASK = 0.5           # metres, one pixel of the house mask
GC = 5               # metres, one cell of the ground grid
NG = SIZE // GC      # 500
QX, QZ = 0.08, 0.05  # steps of x/y and z in metres
NAME = re.compile(r"-(\d{5})_(\d{4})_25\.copc\.laz$", re.I)
VERSION = 1


def read_parts(folder):
    """all outlines of a tile: list of int arrays (n, 2) in cm from the south-west corner, and the names of the files"""
    polys, names = [], []
    if not os.path.isdir(folder):
        return polys, names
    for f in sorted(os.listdir(folder)):
        if not f.endswith(".bin"):
            continue
        b = open(os.path.join(folder, f), "rb").read()
        if b[:4] != b"PNP1":
            continue
        n = struct.unpack("<I", b[4:8])[0]
        cnt = np.frombuffer(b, "<u4", n, 8).astype(np.int64)
        xy = np.frombuffer(b, "<i4", int(cnt.sum()) * 2, 8 + 4 * n).reshape(-1, 2)
        at = np.concatenate([[0], np.cumsum(cnt)])
        polys += [xy[at[i]:at[i + 1]] for i in range(n)]
        names.append(f[:-4])
    return polys, names


def house_mask(polys):
    """5000 x 5000 pixels: 1 = inside an outline or within about 0.75 m of it; rows from the south"""
    from PIL import Image, ImageDraw, ImageFilter
    n = int(SIZE / MASK)
    im = Image.new("L", (n, n), 0)
    dr = ImageDraw.Draw(im)
    for p in polys:
        q = (p / (100 * MASK) - 0.5).tolist()
        if len(q) >= 3:
            dr.polygon([tuple(v) for v in q], fill=255, outline=255)
    near = im.filter(ImageFilter.MaxFilter(3))
    return np.asarray(near) > 0, np.asarray(im) > 0


def fill(a, ok):
    """fill the empty cells of a grid from the cells around them (coarser and coarser)"""
    if ok.all() or not ok.any():
        return a
    h, w = a.shape
    H, W = (h + 1) // 2, (w + 1) // 2
    s = np.zeros((H * 2, W * 2)); c = np.zeros((H * 2, W * 2))
    s[:h, :w] = np.where(ok, a, 0); c[:h, :w] = ok
    S = s.reshape(H, 2, W, 2).sum((1, 3)); C = c.reshape(H, 2, W, 2).sum((1, 3))
    up = fill(np.where(C > 0, S / np.maximum(C, 1), 0), C > 0) if H > 1 or W > 1 else np.where(C > 0, S / np.maximum(C, 1), 0)
    # soft: each empty cell takes the mean of the 3 x 3 coarse cells around it
    P = np.pad(up, 1, mode="edge")
    m = sum(P[1 + i:1 + i + H, 1 + j:1 + j + W] for i in (-1, 0, 1) for j in (-1, 0, 1)) / 9
    out = np.array(a, dtype=float); big = np.repeat(np.repeat(m, 2, 0), 2, 1)[:h, :w]
    out[~ok] = big[~ok]
    return out


def open_laz(path):
    import laspy
    sel = None
    try:   # read only what we need: about a third faster
        sel = laspy.DecompressionSelection.base().decompress_z().decompress_classification()
    except Exception:
        pass
    kw = {"laz_backend": laspy.LazBackend.Lazrs}
    if sel is not None:
        kw["decompression_selection"] = sel
    return laspy.open(path, **kw)


def one(job):
    path, N, E, parts, out, meta = job
    t0 = time.time()
    try:
        polys, names = read_parts(parts)
        if not polys:
            return (N, E, "no houses", 0, 0, 0)
        near, core = house_mask(polys)
        PX, PZ, PF, GX, GZ = [], [], [], [], []
        total = hits = 0
        with open_laz(path) as f:
            hd = f.header
            sx, sy, sz = hd.scales; ox, oy, oz = hd.offsets
            date = str(hd.creation_date) if hd.creation_date else ""
            for p in f.chunk_iterator(1_500_000):
                total += len(p)
                cls = np.asarray(p.classification)
                x = np.asarray(p.X) * sx + (ox - E * 100); y = np.asarray(p.Y) * sy + (oy - N * 100)
                z = np.asarray(p.Z) * sz + oz
                ok = (x >= 0) & (x < SIZE) & (y >= 0) & (y < SIZE) & (cls != 7) & (cls != 18)
                g = ok & ((cls == 2) | (cls == 9))
                GX.append(((y[g] // GC).astype(np.int32) * NG + (x[g] // GC).astype(np.int32))); GZ.append(z[g].astype(np.float32))
                ix = np.zeros(len(x), np.int32); ix[ok] = (y[ok] / MASK).astype(np.int32) * near.shape[1] + (x[ok] / MASK).astype(np.int32)
                m = ok & ~g & (cls != 17) & near.ravel()[ix]
                k = g & core.ravel()[ix]                      # ground INSIDE an outline: the house is newer than the scan, or a carport
                k &= (np.arange(len(x)) % 3 == 0)
                hits += int(m.sum())
                rn = np.asarray(p.return_number); nr = np.asarray(p.number_of_returns)
                fl = ((rn == nr) * 1 + (nr > 1) * 2).astype(np.uint8)
                for q, add in ((m, 0), (k, 4)):
                    PX.append(np.stack([x[q], y[q]], 1).astype(np.float32)); PZ.append(z[q].astype(np.float32)); PF.append(fl[q] + np.uint8(add))
        gx = np.concatenate(GX); gz = np.concatenate(GZ); del GX, GZ
        if len(gz) < 100:
            return (N, E, "no ground points", 0, 0, time.time() - t0)
        # middle height of the ground in each 5 m cell, then fill the cells under the houses
        o = np.lexsort((gz, gx)); gx = gx[o]; gz = gz[o]
        u, at, cnt = np.unique(gx, return_index=True, return_counts=True)
        G = np.zeros(NG * NG); ok = np.zeros(NG * NG, bool); G[u] = gz[at + cnt // 2]; ok[u] = True
        G = fill(G.reshape(NG, NG), ok.reshape(NG, NG))
        xy = np.concatenate(PX); z = np.concatenate(PZ); fl = np.concatenate(PF); del PX, PZ, PF
        g = G[(xy[:, 1] // GC).astype(int), (xy[:, 0] // GC).astype(int)]
        h = z - g
        keep = (h > -3) & (h < 250)
        xy, h, fl, g = xy[keep], h[keep], fl[keep], g[keep]
        # order by 20 m cell; inside a cell by row, so that it packs well
        cx = (xy[:, 0] // CELL).astype(np.int32); cy = (xy[:, 1] // CELL).astype(np.int32)
        qx = np.clip((xy[:, 0] - cx * CELL) / QX, 0, 255).astype(np.uint8); qy = np.clip((xy[:, 1] - cy * CELL) / QX, 0, 255).astype(np.uint8)
        o = np.lexsort((qx, qy >> 3, cx, cy))
        cell = (cy * NC + cx)[o]; qx, qy, fl = qx[o], qy[o], fl[o]
        qz = np.clip(np.round((h[o] + 3) / QZ), 0, 65535).astype(np.uint16)   # + 3 m: a little below the ground is possible on a slope
        counts = np.bincount(cell, minlength=NC * NC).astype("<u4")
        # the ground grid: only near houses (30 m), cm above z0
        pix = int(GC / MASK)
        nh = core.reshape(NG, pix, NG, pix).any((1, 3)); P = np.pad(nh, 6)
        nr = np.zeros_like(nh)
        for i in range(13):
            for j in range(13):
                nr |= P[i:i + NG, j:j + NG]
        z0 = float(np.floor(G[nr].min() if nr.any() else G.min()))
        gq = np.where(nr, np.clip(np.round((G - z0) * 100), 0, 65534), 65535).astype("<u2")
        blocks = [counts.tobytes(), qx.tobytes(), qy.tobytes(), (qz & 255).astype(np.uint8).tobytes(), (qz >> 8).astype(np.uint8).tobytes(), fl.tobytes(), gq.tobytes()]
        packed = [zlib.compress(b, 6) for b in blocks]
        head = {"v": VERSION, "tile": [N * 100, E * 100], "size": SIZE, "cell": CELL, "qx": QX, "qz": QZ, "zoff": 3, "gc": GC, "z0": z0, "n": int(len(qx)),
                "total": int(total), "ground": int(len(gz)), "perM2": round(total / (SIZE * SIZE), 2), "onM2": round(hits / max(1, near.sum() * MASK * MASK), 2),
                "date": (meta or {}).get("date") or date, "kn": names, "len": [len(b) for b in packed]}
        hj = json.dumps(head, separators=(",", ":")).encode()
        with open(out, "wb") as f:                        # in one go; no rename: his folder does not allow to replace a file by an other one
            f.write(b"PNL1" + struct.pack("<I", len(hj)) + hj + b"".join(packed))
        return (N, E, "ok", int(len(qx)), os.path.getsize(out), time.time() - t0, head["perM2"], head["onM2"])
    except Exception as e:   # one bad file must not stop the others
        return (N, E, "ERROR %s: %s" % (type(e).__name__, e), 0, 0, time.time() - t0)


def done_names(out):
    """the kommuner that an output file was made with, or None"""
    try:
        with open(out, "rb") as f:
            if f.read(4) != b"PNL1":
                return None
            n = struct.unpack("<I", f.read(4))[0]
            h = json.loads(f.read(n))
            whole = os.path.getsize(out) == 8 + n + sum(h["len"])
            return h["kn"] if h.get("v") == VERSION and whole else None
    except Exception:
        return None


def find(a, sizes, tried):
    jobs = []
    for root, _, files in os.walk(a.laser):
        for f in files:
            m = NAME.search(f)
            if not m:
                continue
            N, E = int(m[1]), int(m[2]); key = "%d_%d" % (N, E)
            if a.only and key not in a.only:
                continue
            path = os.path.join(root, f); size = os.path.getsize(path); want = sizes.get(key)
            if size < 1000 or (want and size != want["bytes"]) or (not want and time.time() - os.path.getmtime(path) < 20):
                continue                                          # still on its way
            parts = os.path.join(a.parts, key); out = os.path.join(a.out, key + ".pnl")
            kn = sorted(x[:-4] for x in os.listdir(parts) if x.endswith(".bin")) if os.path.isdir(parts) else []
            sig = (key, size, ",".join(kn))
            if sig in tried or not kn:
                continue
            if not a.again and done_names(out) == kn:
                continue
            tried.add(sig); jobs.append((a.first.index(key) - 1000 if key in a.first else (want or {}).get("order", 1e9), (path, N, E, parts, out, want)))
    return [j for _, j in sorted(jobs, key=lambda q: q[0])]


def main():
    ap = argparse.ArgumentParser()
    for k in ("--laser", "--parts", "--out"):
        ap.add_argument(k, required=True)
    ap.add_argument("--list"); ap.add_argument("--jobs", type=int, default=2); ap.add_argument("--only"); ap.add_argument("--first", default=""); ap.add_argument("--watch", type=int, default=0); ap.add_argument("--again", action="store_true"); ap.add_argument("--seconds", type=int, default=0)
    a = ap.parse_args()
    a.only = set(a.only.split(",")) if a.only else None; a.first = a.first.split(",")
    os.makedirs(a.out, exist_ok=True)
    sizes = {}
    if a.list:
        for i, r in enumerate(json.load(open(a.list))):
            sizes["%d_%d" % tuple(r[0])] = {"bytes": r[2], "date": r[5] if len(r) > 5 else "", "order": i}
    try:
        os.nice(10)
    except Exception:
        pass
    tried, n, bad, last, start, longest, left = set(), 0, 0, time.time(), time.time(), 20, 0
    with Pool(a.jobs, maxtasksperchild=8) as pool:
        run, jobs = [], []
        while True:
            for r in [x for x in run if x.ready()]:
                run.remove(r); r = r.get(); n += 1; bad += r[2] != "ok"; last = time.time(); longest = max(longest, r[5])
                print("%s %d_%d %s%s" % (time.strftime("%H:%M:%S"), r[0], r[1], r[2], "" if r[2] != "ok" else "  %d points on houses, %.1f MB, %.0f s, %.1f points/m2 (%.1f on houses)" % (r[3], r[4] / 1e6, r[5], r[6], r[7])), flush=True)
            full = a.seconds and time.time() - start > a.seconds - longest * 1.3          # no new tile when it could not be ready in time
            if not jobs and (not full or not run):
                jobs = find(a, sizes, tried)
            while jobs and len(run) < a.jobs and not full:
                run.append(pool.apply_async(one, (jobs.pop(0),)))
            if not run and (full or not jobs):
                left = len(jobs)
                if full or not a.watch or time.time() - last > a.watch:
                    break
                time.sleep(20)
            time.sleep(0.05)
    print("laser: %d tiles done, %d of them without a result%s" % (n, bad, ", time is up, %d or more left" % left if left else ""), flush=True)
    return 3 if left else 0


if __name__ == "__main__":
    sys.exit(main())
