#!/usr/bin/env python3
# PintsNow: the trees of the 3D map, modelled and lit in Blender (owner 2 Jan 2027, I-207: "if you can improve the 3D models for the trees").
# Output: docs/trees/winter-<ver>.webp and summer-<ver>.webp (1024 x 512) and the table between art:start and art:end in js/trees3d.js.
# Needs:  pip install bpy (5.x) numpy pillow. On our machine: /home/claude/bl/venv/bin/python. About 5 minutes of computing for all shapes.
# 1. models:  python scripts/art/trees.py --spp 12 --out /tmp/trees            (only some: --only spruce,pine   one shape: --n 0)
# 2. sheets:  python scripts/art/trees.py --out /tmp/trees --sheet docs/trees --ver 1     new pictures = a new number, phones keep the old file for ever
#    ideas:   python scripts/art/trees.py --ten --px 192 --spp 12 --out /tmp/ten          ten different ones of each kind, to choose from
# How it works: each shape is a real 3D model, 1 tree high, made by rules with a fixed seed (the same picture every time). The camera looks like the
#   tilted map (55 degrees from straight down, to the north); the sun is nearly the sun of js/houses3d.js (south-west). Two pictures of each shape:
#   light (sun + sky, shadows between the branches) and mask (leaf or stem, snow on what looks up). They go into one picture as DATA:
#   red = light, green = leaf 1 / stem 0, blue = snow, alpha = tree. The colours (season, dusk, night, day) are made in the app's shader (COL there).
import sys, os, math, random, json, argparse
import numpy as np
import bpy, bmesh
from mathutils import Vector, kdtree, noise

TILT = math.radians(55); CT, ST = math.cos(TILT), math.sin(TILT)
SUN_AZ, SUN_Z = math.radians(244), math.radians(48)   # a little lower and more from the left than on the houses (222, 34): more form on a round crown


class M:   # a mesh that grows: corners, sides, and for each side: 0 stem, 1 leaf or needle, 2 fine twig, + how dark the thing itself is
    def __init__(s): s.v, s.f, s.k, s.a = [], [], [], []
    def add(s, v, f, kind, alb=1.0):
        o = len(s.v); s.v += [tuple(p) for p in v]; s.f += [tuple(i + o for i in q) for q in f]; s.k += [kind] * len(f); s.a += [alb] * len(f)
    def tube(s, pts, rad, kind, n=5, alb=1.0):   # a round branch through points
        pts = [Vector(p) for p in pts]; R = []; up = Vector((0.13, 0.21, 1)).normalized()
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); a = d.cross(up)
            a = a.normalized() if a.length > 1e-4 else Vector((1, 0, 0)); b = d.cross(a).normalized()
            R.append([p + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * rad[i] for k in range(n)])
        v = [q for r in R for q in r]; f = []
        for i in range(len(pts) - 1):
            for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; f.append((a, b, b + n, a + n))
        f.append(tuple(range((len(pts) - 1) * n, len(pts) * n))); s.add(v, f, kind, alb)
    def blade(s, p, d, side, up, L, w, t, kind=1, alb=1.0, droop=0.0):   # a flat leaf-like spike: thick near the foot, pointed at the end
        p, d, side, up = Vector(p), Vector(d), Vector(side), Vector(up); rows = [(0.0, 0.25), (0.3, 1.0), (0.68, 0.72)]; v = []
        for q, k in rows:
            c = p + d * (L * q) - Vector((0, 0, droop * L * q * q)); v += [c + side * (w * k), c + up * (t * k), c - side * (w * k), c - up * (t * k * 0.8)]
        v.append(p + d * L - Vector((0, 0, droop * L))); f = []
        for i in range(2):
            for k in range(4): a, b = i * 4 + k, i * 4 + (k + 1) % 4; f.append((a, a + 4, b + 4, b))
        for k in range(4): f.append((8 + k, 12, 8 + (k + 1) % 4))
        f.append((0, 1, 2, 3)); s.add(v, f, kind, alb)
    def puff(s, c, r, rz, seed, kind=1, sub=2, rough=0.22, alb=1.0, turn=None):   # a small uneven ball: a bunch of leaves
        v, f = ICO[sub]; c = Vector(c); out = []
        for p in v:
            n = noise.noise(Vector(p) * 1.9 + Vector((seed * 7.3, seed * 3.1, seed * 1.7))) * rough + noise.noise(Vector(p) * 4.3 + Vector((seed * 2.3, 9.1, seed * 5.7))) * rough * 0.7
            q = Vector((p[0] * r, p[1] * r, p[2] * rz)) * (1 + n); out.append(c + (turn @ q if turn else q))
        s.add(out, f, kind, alb)


def ico(sub):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=1); o = bpy.context.object; me = o.data
    r = ([tuple(v.co) for v in me.vertices], [tuple(p.vertices) for p in me.polygons]); bpy.data.objects.remove(o); return r
ICO = {}


# ---------- the trees: 1 high, foot at 0, 0, 0 ----------
def spruce(rnd, R=0.2, rows=14, hang=0.42):   # gran: clear layers, each one a wreath of branches that hang, with a live edge
    m = M(); m.tube([(0, 0, 0), (0, 0, 0.5), (0, 0, 0.99)], [0.016, 0.009, 0.0015], 0, 7, 0.5)
    for i in range(rows):
        q = i / rows; z = 0.1 + 0.85 * (1 - (1 - q) ** 1.28); L = (R * (1 - q) ** 0.9 * (0.93 if i % 2 else 1.07) + 0.012) * (0.84 if i == 0 else 1); n = max(5, int(round(11 - 5.5 * q))); a0 = rnd.random() * 6.28; gap = 0.85 * 1.28 * (1 - q) ** 0.28 / rows
        for k in range(n):
            a = a0 + (k + rnd.uniform(-0.3, 0.3)) * 2 * math.pi / n; l = L * rnd.uniform(0.8, 1.15); ca, sa = math.cos(a), math.sin(a); rise = 0.06 - hang * (1 - 0.75 * q)
            d = Vector((ca, sa, rise)).normalized(); side = Vector((-sa, ca, 0)); up = d.cross(side); up = up if up.z > 0 else -up; p = Vector((0, 0, z + rnd.uniform(-0.1, 0.1) * gap)); alb = rnd.uniform(0.84, 1.06)
            m.blade(p, d, side, up, l, l * 0.2 + 0.005, l * 0.1 + 0.004, 1, alb, 0.2)
            for t in (0.28, 0.46, 0.64, 0.81):   # the side twigs: the saw edge of a spruce
                for sg in (-1, 1):
                    b = (d * 0.74 + side * sg * 0.7 - Vector((0, 0, 0.2))).normalized(); w = l * (0.52 - 0.4 * t) * rnd.uniform(0.85, 1.15); c = p + d * (l * t) - Vector((0, 0, 0.2 * l * t * t)); sd = b.cross(up).normalized()
                    m.blade(c, b, sd, up, w, w * 0.24 + 0.003, w * 0.13 + 0.002, 1, alb * rnd.uniform(0.92, 1.05), 0.25)
    m.blade((0, 0, 0.925), (0, 0, 1), (1, 0, 0), (0, 1, 0), 0.075, 0.007, 0.007); return m


def grow(rnd, inside, n, start, step=0.03, near=0.16, kill=0.055, up=0.25, steps=90, wild=0.22, low=0):   # branches that grow to free places in the crown (space colonization)
    """inside(x, y, z) = is this place in the crown; start = the stem [(x, y, z), ...]. Returns points, parents."""
    A = []
    while len(A) < n:
        p = (rnd.uniform(-0.55, 0.55), rnd.uniform(-0.55, 0.55), rnd.uniform(0.02, 1.0))
        if inside(*p): A.append(Vector(p))
    P = [Vector(p) for p in start]; par = [-1] + list(range(len(P) - 1)); alive = [True] * len(A)
    for _ in range(steps):
        kd = kdtree.KDTree(len(P)); [kd.insert(p, i) for i, p in enumerate(P) if i >= low]; kd.balance(); pull = {}   # no branch under `low`
        for i, a in enumerate(A):
            if not alive[i]: continue
            _, j, d = kd.find(a)
            if d < kill: alive[i] = False
            elif d < near: pull.setdefault(j, Vector((0, 0, 0))); pull[j] += (a - P[j]).normalized()
        if not pull: break
        for j, v in pull.items():
            d = (v.normalized() + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * wild + Vector((0, 0, up))).normalized(); P.append(P[j] + d * step); par.append(j)
    return P, par
def thick(P, par, tip, power=2.35):   # a branch is as strong as all that it carries
    n = len(P); k = [[] for _ in range(n)]; [k[p].append(i) for i, p in enumerate(par) if p >= 0]; r = [0.0] * n
    for i in range(n - 1, -1, -1): r[i] = tip if not k[i] else sum(r[c] ** power for c in k[i]) ** (1 / power)
    return r, k
def wood(m, P, par, r, kids, kind_of, scale=1.0, alb=1.0):   # draw the branches as chains, thick ones round, thin ones with 3 sides
    done = set()
    for i in range(len(P)):
        for c in (kids[i] if i else kids[0]):
            if c in done: continue
            chain = [i, c]; done.add(c)
            while kids[chain[-1]]: b = max(kids[chain[-1]], key=lambda q: r[q]); done.add(b); chain.append(b) if r[b] > 0 else None
            rr = [r[q] * scale for q in chain]; rr[0] = min(rr[0], rr[1] * 1.25) if i else rr[0]; big = rr[1]
            m.tube([P[q] for q in chain], rr, kind_of(big), 7 if big > 0.008 else 4 if big > 0.003 else 3, alb)
def twigs(m, rnd, P, par, r, kids, L, hang, count, rad, kind=1, lim=0.0035, spread=0.9):   # the fine outer twigs that make a crown full
    for i in range(1, len(P)):
        if r[i] > lim: continue
        d = (P[i] - P[par[i]]).normalized()
        for _ in range(count if kids[i] else count + 2):
            v = (d + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * spread).normalized(); l = L * rnd.uniform(0.5, 1.25); q = [P[i]]
            for t in (1, 2, 3): v = (v + Vector((0, 0, -hang))).normalized(); q.append(q[-1] + v * l / 3)
            m.tube(q, [rad, rad * 0.85, rad * 0.65, rad * 0.35], kind, 3)
def leaves(m, rnd, P, r, kids, size, flat, every=1.0, lim=0.004, hang=0.0, sub=1, rough=0.3, lobes=0, mid=0.55):   # bunches of leaves on the outer branches, in some big balls with dark between them
    C = Vector((0, 0, mid)); G = []
    for i in range(lobes): y = 1 - 2 * (i + 0.5) / lobes; a = i * 2.39996 + rnd.uniform(-0.25, 0.25); q = math.sqrt(1 - y * y); G.append(Vector((math.cos(a) * q, math.sin(a) * q, y)))
    for i in range(1, len(P)):
        if r[i] > lim or rnd.random() > every: continue
        for _ in range(1 if kids[i] else 2):
            s = size * rnd.uniform(0.7, 1.25); c = P[i] + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.7, 0.9) - hang)) * s * 0.7; alb = rnd.uniform(0.84, 1.08)
            if G: d = c - C; u = d.normalized(); g = min(math.acos(max(-1, min(1, u.dot(q)))) for q in G); t = max(0.0, min(1.0, (g - 0.2) / 0.42)); c = C + d * (1.05 - 0.27 * t * t * (3 - 2 * t)); alb *= 1 - 0.2 * t
            m.puff(c, s, s * flat, rnd.random() * 90, 1, sub, rough, alb)


def stem_line(rnd, top, bend, n=12):
    a, b = rnd.uniform(0, 6.28), rnd.uniform(0, 6.28); return [(math.cos(a) * bend * math.sin(math.pi * 0.9 * i / n) + math.cos(b) * bend * 0.4 * math.sin(2.4 * math.pi * i / n), 0.6 * (math.sin(a) * bend * math.sin(math.pi * 0.9 * i / n)), top * i / n) for i in range(n + 1)]
def pine(rnd, low=0.56, R=0.2, pads=9, bend=0.03):   # tall: a bare red stem, a crown of clouds. The stem shows through
    m = M(); S = stem_line(rnd, 0.93, bend); n = len(S); m.tube(S, [0.0175 * (1 - 0.72 * i / (n - 1)) + 0.0015 for i in range(n)], 0, 8); at = lambda z: Vector(S[min(n - 1, int(z / 0.93 * (n - 1)))]).lerp(Vector(S[min(n - 1, int(z / 0.93 * (n - 1)) + 1)]), (z / 0.93 * (n - 1)) % 1)
    for i in range(pads):
        q = i / (pads - 1); z = low + (0.93 - low) * q; a = i * 2.4 + rnd.uniform(-0.5, 0.5); out = R * (0.95 - 0.72 * q ** 1.5) * rnd.uniform(0.78, 1.12); b = at(z); rise = 0.05 + 0.03 * q; e = b + Vector((math.cos(a) * out * 0.72, math.sin(a) * out * 0.72, rise)); m.tube([b, b.lerp(e, 0.5) + Vector((0, 0, -0.008)), e], [0.0065 - 0.003 * q, 0.005, 0.0025], 0, 5)
        w = R * (0.5 - 0.1 * q) * rnd.uniform(0.9, 1.15); k = int(62 - 18 * q)
        for _ in range(k):
            t, u = rnd.uniform(0, 6.28), math.sqrt(rnd.random()); c = e + Vector((math.cos(t) * w * u, math.sin(t) * w * u, (1 - u * u) * w * 0.34 + rnd.uniform(-0.006, 0.01))); s = w * rnd.uniform(0.15, 0.25); m.puff(c, s, s * 0.74, rnd.random() * 90, 1, 2, 0.55, rnd.uniform(0.84, 1.08))
    for _ in range(44):   # the top
        t, u = rnd.uniform(0, 6.28), math.sqrt(rnd.random()) * R * 0.36; s = R * rnd.uniform(0.085, 0.135); m.puff((S[-1][0] + math.cos(t) * u, S[-1][1] + math.sin(t) * u, 0.955 - u * 0.5 + rnd.uniform(-0.01, 0.012)), s, s * 0.8, rnd.random() * 90, 1, 2, 0.55, rnd.uniform(0.9, 1.08))
    for _ in range(5): z = rnd.uniform(low * 0.55, low * 0.95); a = rnd.uniform(0, 6.28); b = at(z); m.tube([b, b + Vector((math.cos(a) * 0.045, math.sin(a) * 0.045, -0.006))], [0.0028, 0.0008], 0, 4)
    return m


def crown(kind, R, low, top=1.0, wide=0.5):   # the outline of a crown: its half width at a height
    def w(z):
        q = (z - low) / (top - low)
        if q <= 0 or q >= 1: return 0
        return R * (math.sin(math.pi * q ** (math.log(0.5) / math.log(wide))) ** (0.55 if kind == "round" else 0.75))
    return w
def leafy(rnd, R, low, wide, green, n=900, fork=0.3, top=0.3, lean=0.012, tip=0.0019, power=2.06, wild=0.22, far=False):   # oak, maple, linden. top = how far the stem goes up through the crown
    w = crown("round", R, low, 0.985, wide); ins = lambda x, y, z: (x * x + y * y) ** 0.5 < w(z); S = [Vector(p) for p in stem_line(rnd, top, lean, max(4, int(top / 0.03)))]
    P, par = grow(rnd, ins, n, S, 0.028, 0.2, 0.05, 0.12, wild=wild, low=int(len(S) * fork / top)); r, kids = thick(P, par, tip, power); m = M(); r[0] *= 1.3; r[1] *= 1.1
    wood(m, P, par, r, kids, lambda q: 0 if q > 0.0045 or green else 1, 1.0)
    if green: leaves(m, rnd, P, r, kids, 0.045, 0.84, 0.85, 0.0052, 0.0, 2, 0.45, 15, (low + 1) / 2 - 0.02)
    elif far: twigs(m, rnd, P, par, r, kids, 0.06, 0.0, 1, 0.0024, 1, 0.006, 0.8)
    else: twigs(m, rnd, P, par, r, kids, 0.05, 0.0, 2, 0.00115)
    return m
def birch(rnd, R, low, green, n=620, bend=0.02, far=False, hang=0.42, tl=0.085):   # a slim white stem up to the top, branches that rise, twigs that hang
    w = crown("egg", R, low, 1.0, 0.42); ins = lambda x, y, z: (x * x + y * y) ** 0.5 < w(z); S = stem_line(rnd, 0.985, bend, 34); P, par = grow(rnd, ins, n, S, 0.027, 0.17, 0.05, 0.55, low=int(34 * low * 0.7)); r, kids = thick(P, par, 0.0011, 2.2); m = M(); ns = len(S)
    for i in range(ns): r[i] = 0.0105 * (1 - i / ns) ** 0.9 + 0.0012
    if far: kids = [[c for c in k if r[c] > 0.0019 or c < ns] for k in kids]; r = [(q * 1.9 + 0.003 * (1 - i / ns)) if i < ns else q * 1.35 + 0.0016 for i, q in enumerate(r)]   # far away the white stem is what says birch
    wood(m, P, par, r, kids, lambda q: 0 if q > 0.0024 else 1, 1.0)
    for i in range(1, ns - 6):   # the dark marks on the bark
        if rnd.random() < 0.55: a = rnd.uniform(-2.6, -0.5); c = Vector(S[i]) + Vector((math.cos(a), math.sin(a), 0)) * r[i] * 0.55; m.puff(c, r[i] * 0.62, r[i] * rnd.uniform(0.25, 0.5), i, 0, 1, 0.1, 0.12)
    if green: leaves(m, rnd, P, r, kids, 0.032, 1.35, 0.85, 0.0026, 0.9, 2, 0.5)
    elif far: twigs(m, rnd, P, par, r, kids, tl * 1.15, hang * 1.15, 1, 0.0026, 1, 0.006, 0.4)
    else: twigs(m, rnd, P, par, r, kids, tl, hang, 2, 0.0013, 1, 0.0022, 0.55)
    return m


# the best three of ten (run --ten to see all ten): narrow, middle, wide. The same tree in summer and in winter
LEAF = [dict(R=0.3, low=0.08, wide=0.52, fork=0.06, top=0.12), dict(R=0.37, low=0.3, wide=0.68, fork=0.27, top=0.33), dict(R=0.46, low=0.19, wide=0.42, fork=0.16, top=0.22, wild=0.45)]   # several stems, a high crown, an old oak
BIRCH = [dict(R=0.19, low=0.3, hang=0.6, tl=0.12), dict(R=0.2, low=0.22, hang=0.75, tl=0.13), dict(R=0.27, low=0.3, hang=0.55, tl=0.11)]   # long hanging twigs: that is a birch
SPRUCE = [dict(R=0.19, rows=11, hang=0.8), dict(R=0.26, rows=15, hang=0.5), dict(R=0.28, rows=11, hang=0.25)]
PINE = [dict(low=0.58, R=0.2, pads=9, bend=0.02), dict(low=0.47, R=0.22, pads=11, bend=0.035), dict(low=0.66, R=0.26, pads=8, bend=0.045)]
SHAPES = {   # name: [function, the shapes, more arguments]. _far = for a tree of some pixels: strong limbs, fewer twigs. _top = from straight above
    "spruce": (spruce, SPRUCE, {}), "pine": (pine, PINE, {}), "birchS": (birch, BIRCH, dict(green=True)), "leafS": (leafy, LEAF, dict(green=True)), "birchB": (birch, BIRCH, dict(green=False)), "leafB": (leafy, LEAF, dict(green=False, n=850)),
    "birchB_far": (birch, BIRCH, dict(green=False, n=130, far=True)), "leafB_far": (leafy, LEAF, dict(green=False, n=210, far=True, tip=0.0036)),
    "spruce_top": (spruce, SPRUCE[2:], {}), "pine_top": (pine, PINE[1:2], {}), "birchS_top": (birch, BIRCH[2:], dict(green=True)), "leafS_top": (leafy, LEAF[:1], dict(green=True)),
}


TEN = {   # --ten: ten different ones of each kind, small and quick. The best three are in SHAPES
    "leafB": (leafy, [dict(R=0.34, low=0.19, wide=0.5, fork=0.24, top=0.36), dict(R=0.27, low=0.17, wide=0.44, fork=0.2, top=0.6), dict(R=0.43, low=0.2, wide=0.54, fork=0.2, top=0.28, wild=0.34), dict(R=0.37, low=0.3, wide=0.68, fork=0.27, top=0.33), dict(R=0.46, low=0.15, wide=0.42, fork=0.14, top=0.2, wild=0.5, tip=0.0024),
        dict(R=0.3, low=0.08, wide=0.52, fork=0.06, top=0.12), dict(R=0.14, low=0.1, wide=0.45, fork=0.08, top=0.82), dict(R=0.38, low=0.13, wide=0.38, fork=0.17, top=0.5), dict(R=0.24, low=0.4, wide=0.5, fork=0.4, top=0.5, wild=0.3), dict(R=0.36, low=0.22, wide=0.56, fork=0.24, top=0.42, lean=0.06, wild=0.3)], dict(green=False, n=850)),
    "birchB": (birch, [dict(R=0.2, low=0.24), dict(R=0.165, low=0.3), dict(R=0.24, low=0.2), dict(R=0.2, low=0.22, hang=0.75, tl=0.13), dict(R=0.14, low=0.16, hang=0.2), dict(R=0.27, low=0.3, hang=0.55, tl=0.11), dict(R=0.18, low=0.4, hang=0.5), dict(R=0.22, low=0.24, bend=0.06), dict(R=0.25, low=0.14, n=900, hang=0.3), dict(R=0.19, low=0.3, n=360, hang=0.6, tl=0.12)], dict(green=False)),
    "spruce": (spruce, [dict(R=0.215, rows=13), dict(R=0.17, rows=15), dict(R=0.255, rows=12), dict(R=0.21, rows=9, hang=0.6), dict(R=0.14, rows=16, hang=0.7), dict(R=0.28, rows=11, hang=0.25), dict(R=0.2, rows=18, hang=0.3), dict(R=0.235, rows=10, hang=0.42), dict(R=0.19, rows=11, hang=0.8), dict(R=0.26, rows=15, hang=0.5)], {}),
    "pine": (pine, [dict(low=0.58, R=0.2, pads=9, bend=0.02), dict(low=0.47, R=0.22, pads=11, bend=0.035), dict(low=0.66, R=0.26, pads=8, bend=0.045), dict(low=0.74, R=0.28, pads=6, bend=0.03), dict(low=0.36, R=0.2, pads=14, bend=0.015), dict(low=0.62, R=0.17, pads=7, bend=0.06), dict(low=0.55, R=0.3, pads=10, bend=0.05), dict(low=0.7, R=0.2, pads=6, bend=0.02), dict(low=0.5, R=0.25, pads=7, bend=0.07), dict(low=0.6, R=0.23, pads=12, bend=0.03)], {}),
}


# ---------- pictures ----------
def scene(spp):
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = spp; s.render.film_transparent = True; s.render.threads_mode = "FIXED"; s.render.threads = 2
    s.cycles.max_bounces = 3; s.cycles.diffuse_bounces = 2; s.cycles.use_adaptive_sampling = False; s.view_settings.view_transform = "Raw"; s.render.image_settings.file_format = "OPEN_EXR"; s.render.image_settings.color_depth = "16"; s.render.image_settings.color_mode = "RGBA"
    try: s.cycles.use_denoising = True; s.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception as e: print("no denoiser", e)
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes["Background"]; geo = nt.nodes.new("ShaderNodeNewGeometry"); sep = nt.nodes.new("ShaderNodeSeparateXYZ"); mr = nt.nodes.new("ShaderNodeMapRange")
    # the sky: light from above, little from below (the ground is dark)
    nt.links.new(geo.outputs["Incoming"], sep.inputs[0]); nt.links.new(sep.outputs["Z"], mr.inputs["Value"]); mr.inputs["From Min"].default_value = 0.25; mr.inputs["From Max"].default_value = -1.0; mr.inputs["To Min"].default_value = 0.03; mr.inputs["To Max"].default_value = 0.6
    nt.links.new(mr.outputs["Result"], bg.inputs["Strength"]); s["bg"] = 1
    L = bpy.data.lights.new("sun", "SUN"); L.energy = 3.1; L.angle = math.radians(9); o = bpy.data.objects.new("sun", L); s.collection.objects.link(o)
    d = Vector((math.sin(SUN_AZ) * math.sin(SUN_Z), math.cos(SUN_AZ) * math.sin(SUN_Z), math.cos(SUN_Z))); o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    c = bpy.data.cameras.new("cam"); c.type = "ORTHO"; c.clip_end = 100; co = bpy.data.objects.new("cam", c); s.collection.objects.link(co); s.camera = co; co.rotation_euler = (TILT, 0, 0); return s, co, o


def mats():
    a = bpy.data.materials.new("light"); a.use_nodes = True; n = a.node_tree; b = n.nodes["Principled BSDF"]; at = n.nodes.new("ShaderNodeVertexColor"); at.layer_name = "alb"
    b.inputs["Roughness"].default_value = 0.9; b.inputs["Specular IOR Level"].default_value = 0.1; mx = n.nodes.new("ShaderNodeVectorMath"); mx.operation = "SCALE"; mx.inputs["Scale"].default_value = 0.6; n.links.new(at.outputs["Color"], mx.inputs[0]); n.links.new(mx.outputs[0], b.inputs["Base Color"])
    e = bpy.data.materials.new("mask"); e.use_nodes = True; n = e.node_tree; n.nodes.clear(); out = n.nodes.new("ShaderNodeOutputMaterial"); em = n.nodes.new("ShaderNodeEmission"); at = n.nodes.new("ShaderNodeVertexColor"); at.layer_name = "msk"; n.links.new(at.outputs["Color"], em.inputs["Color"]); n.links.new(em.outputs[0], out.inputs["Surface"]); return a, e


SNOW = {"spruce": (-0.05, 0.3, 0.004, 0.9), "pine": (0.2, 0.4, 0.07, 0.5), "birchS": (0.2, 0.4, 0.07, 0.5), "leafS": (0.2, 0.4, 0.07, 0.5), "birchB": (-0.05, 0.4, 0.012, 0.0), "leafB": (-0.05, 0.45, 0.012, 0.0)}   # looks up from, width, free above, patches
def snow_of(me, name):   # how much snow lies on a side: it looks up, nothing is right above it, and here and there a patch fell off
    from mathutils.bvhtree import BVHTree
    bvh = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices for p in me.polygons]); o = []; lo, wd, free, pat = SNOW[name.split("_")[0]]
    for p in me.polygons:
        c = p.center; hit = bvh.ray_cast(c + p.normal * 0.0012 + Vector((0, 0, 0.0012)), Vector((-0.1, -0.14, 1)).normalized(), free)[0]
        x = max(0.0, min(1.0, (p.normal.z - lo) / wd)); g = noise.noise(c * 17) + 0.5 * noise.noise(c * 41); o.append(0.0 if c.z < 0.035 else x * (0.3 if hit else 1.0) * max(0.0, min(1.0, 1 - pat * max(0.0, 0.25 - g) * 2.2)))
    return o


def render(name, i, mesh, px, out, s, cam, mt):   # name_top = seen from straight above (the flat map in summer); name_far = half the size
    top = name.endswith("_top"); ct, st = (1.0, 0.0) if top else (CT, ST)
    me = bpy.data.meshes.new(name); me.from_pydata(mesh.v, [], mesh.f); b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free(); me.update()   # every side looks outwards: the snow needs it
    ob = bpy.data.objects.new(name, me); s.collection.objects.link(ob); sn = snow_of(me, name)
    al = me.color_attributes.new("alb", "FLOAT_COLOR", "CORNER"); mk = me.color_attributes.new("msk", "FLOAT_COLOR", "CORNER")
    for p in me.polygons:
        k = mesh.k[p.index]; a = mesh.a[p.index]
        for li in p.loop_indices: al.data[li].color = (a, a, a, 1); mk.data[li].color = (0.0 if k == 0 else 1.0, sn[p.index], 0, 1)
    v = np.array(mesh.v); sx = v[:, 0]; sy = v[:, 1] * ct + v[:, 2] * st; hw = float(np.abs(sx).max()) + 0.012; lo, hi = float(sy.min()) - 0.012, float(sy.max()) + 0.012
    H = px; W = int(math.ceil(hw * 2 * H / (hi - lo) / 4) * 4); hw = W * (hi - lo) / H / 2; s.render.resolution_x = W * 2; s.render.resolution_y = H * 2; s.render.resolution_percentage = 100
    cam.data.ortho_scale = max(hw * 2, hi - lo); mid = (lo + hi) / 2; d = Vector((0, st, -ct)); up = Vector((0, ct, st)); cam.rotation_euler = (0 if top else TILT, 0, 0); cam.location = up * mid - d * 10; res = {}
    for tag, m in (("light", mt[0]), ("mask", mt[1])):
        me.materials.clear(); me.materials.append(m); s.cycles.samples = ARGS.spp if tag == "light" else max(24, ARGS.spp // 2); s.cycles.use_denoising = tag == "light"; f = os.path.join(out, f"{name}{i}-{tag}.exr"); s.render.filepath = f; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(f); a = np.empty(len(im.pixels), np.float32); im.pixels.foreach_get(a); res[tag] = a.reshape(im.size[1], im.size[0], 4)[::-1]; bpy.data.images.remove(im)
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    down = lambda a: (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4
    L, K = down(res["light"]), down(res["mask"]); al = np.clip(K[..., 3], 0, 1); q = np.maximum(al, 1e-4)
    lit = np.clip(L[..., :3].mean(2) / np.maximum(L[..., 3], 1e-4), 0, 4); rb = float(np.percentile(np.abs(sx), 99.5))
    o = np.stack([lit, np.clip(K[..., 0] / q, 0, 1), np.clip(K[..., 1] / q, 0, 1), al], 2); np.save(os.path.join(out, f"{name}{i}.npy"), o.astype(np.float32))
    json.dump(dict(w=W, h=H, hw=hw, lo=lo, hi=hi, r=rb, tri=sum(len(f) - 2 for f in mesh.f)), open(os.path.join(out, f"{name}{i}.json"), "w")); print(name, i, W, H, "r %.3f" % rb, "polys", len(mesh.f), "light p5/50/95/99", np.round(np.percentile(lit[al > 0.5], [5, 50, 95, 99]), 3))


# ---------- one sheet for winter and one for the time with leaves (1024 x 512), and the table for the app ----------
WHITE = 0.6   # this much light = 1 in the picture
ROWS = [("near", 184, 168, 8), ("far", 104, 92, 6), ("top", 104, 92, 6)]   # height of a place in the sheet, height of the tree in it, free edge
def small(a, h):   # [light, leaf, snow, alpha] -> smaller, edges right (the numbers count by how much tree is there)
    from PIL import Image
    w = max(1, round(a.shape[1] * h / a.shape[0])); al = a[..., 3]; ch = [np.clip(a[..., 0] / WHITE, 0, 1) ** (1 / 2.2) * al, a[..., 1] * al, a[..., 2] * al, al]
    o = [np.asarray(Image.fromarray(c.astype(np.float32)).resize((w, h), Image.LANCZOS if h > a.shape[0] * 0.7 else Image.BOX)) for c in ch]; al = np.clip(o[3], 0, 1); return np.stack([np.clip(c / np.maximum(al, 1e-3), 0, 1) for c in o[:3]] + [al], 2)
def spread(im):   # the numbers go on outside the tree, or its edge gets wrong colours when the picture is made smaller
    al = im[..., 3:4]; c = im[..., :3] * (al > 0.02); w = (al > 0.02).astype(np.float32)
    for _ in range(24):
        C = sum(np.roll(c, d, (0, 1)) for d in ((1, 0), (-1, 0), (0, 1), (0, -1))); Q = sum(np.roll(w, d, (0, 1)) for d in ((1, 0), (-1, 0), (0, 1), (0, -1))); new = (w == 0) & (Q > 0); c = np.where(new, C / np.maximum(Q, 1), c); w = np.where(new, 1, w)
    mean = (c * w).sum((0, 1)) / max(1, w.sum()); return np.concatenate([np.where(w > 0, c, mean), al], 2)
def outline(a):   # a = one place of the sheet [h, w, 4] -> the half width at the foot, 1/3, 2/3 and the top, in hundredths: a hull that holds the whole tree
    h, w = a.shape[:2]; on = a[..., 3] > 0.03; x = np.abs(np.arange(w) + 0.5 - w / 2)[None, :] * on; r = np.maximum.accumulate(x, 1)[:, -1][::-1] / (w / 2); r = np.maximum(r, np.maximum(np.roll(r, 1), np.roll(r, -1))) + 3.0 / w; k = np.zeros(4); t = np.arange(h) / (h - 1) * 3
    for i in range(4): m = np.abs(t - i) <= 1; k[i] = (r * m).max()   # wide enough at first, then tighter while the lines between the 4 points still hold everything
    for _ in range(60):
        for i in range(4):
            c = k.copy(); c[i] = max(0.02, c[i] - 0.02); j = np.minimum(t.astype(int), 2); f = t - j; 
            if (c[j] * (1 - f) + c[j + 1] * f >= np.minimum(r, 1)).all(): k = c
    return [int(math.ceil(min(1, v) * 100)) for v in k]
def sheet(src, out, ver, q):
    from PIL import Image
    txt = []; os.makedirs(out, exist_ok=True)
    for season, kinds in (("winter", ["spruce", "pine", "birchB", "leafB"]), ("summer", ["spruce", "pine", "birchS", "leafS"])):
        S = np.zeros((512, 1024, 4), np.float32); place = {}; shelf = [[0, 184, 0], [184, 184, 0], [368, 104, 0]]   # y, height, used
        items = [("near", k, i) for k in kinds for i in range(3)] + [("far", k, i) for k in kinds for i in range(3)] + ([("top", k, 0) for k in kinds] if season == "summer" else [])
        for row, k, i in sorted(items, key=lambda t: t[0] != "near"):
            _, H, h, edge = next(r for r in ROWS if r[0] == row); name = f"{k}_top0" if row == "top" else f"{k}_far{i}" if row == "far" and os.path.exists(f"{src}/{k}_far{i}.npy") else f"{k}{i}"
            j = json.load(open(f"{src}/{name}.json")); a = small(np.load(f"{src}/{name}.npy"), h); w = int(math.ceil((a.shape[1] + 2 * edge) / 8) * 8); per = h / (j["hi"] - j["lo"])
            r = next((q for q in reversed(shelf) if q[1] >= H and q[2] + w <= 1024 and (row != "near" or q[1] == 184)), None); assert r, (season, name, "no room", shelf); x, y = r[2], r[0]; r[2] += w
            ix, oy = x + (w - a.shape[1]) // 2, y + (H - h) // 2; S[oy:oy + h, ix:ix + a.shape[1]] = a; off = (ix + a.shape[1] / 2 - x - w / 2) / per   # the stem stands in the middle of the place
            lo, hi = j["lo"] - (H - h - (oy - y)) / per, j["hi"] + (oy - y) / per; f = 1 if row == "top" else 1 / ST; place[(row, k, i)] = [x, y, w, H, round((w / 2 / per + abs(off)) * 1000), round(lo * f * 1000), round(hi * f * 1000), round(j["r"] * 1000)] + outline(S[y:y + H, x:x + w])
        tab = [place[t] for t in items]; im = Image.fromarray((np.clip(spread(S), 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA"); f = f"{season}-{ver}.webp"; im.save(os.path.join(out, f), "WEBP", quality=q, alpha_quality=45, method=6, exact=True); im.save(f"{src}/{season}.png")
        txt.append(f'    {season}: ["{f}", "' + "|".join(" ".join(map(str, t)) for t in tab) + '"]'); print(season, f, os.path.getsize(os.path.join(out, f)), "bytes", len(tab), "shapes")
    js = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../docs/js/trees3d.js"); t = open(js).read(); a, b = t.index("  // art:start"), t.index("  // art:end"); open(js, "w").write(t[:a] + "  // art:start\n  var ART = pics(1024, 512, %.4f, {\n" % math.degrees(TILT) + ",\n".join(txt) + " });\n" + t[b:])


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--only", default=""); ap.add_argument("--px", type=int, default=256); ap.add_argument("--spp", type=int, default=48); ap.add_argument("--out", default="/tmp/trees2/art"); ap.add_argument("--n", default=""); ap.add_argument("--ten", action="store_true"); ap.add_argument("--sheet", default="", help="a folder: only pack the pictures of --out into the sheets and write the table in js/trees3d.js"); ap.add_argument("--ver", default="1"); ap.add_argument("--q", type=int, default=50)
    ARGS = ap.parse_args(); os.makedirs(ARGS.out, exist_ok=True)
    if ARGS.sheet: sheet(ARGS.out, ARGS.sheet, ARGS.ver, ARGS.q); sys.exit(0)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for q in (1, 2, 3): ICO[q] = ico(q)
    s, cam, sun = scene(ARGS.spp); mt = mats()
    for name, (fn, args, more) in (TEN if ARGS.ten else SHAPES).items():
        if ARGS.only and name not in ARGS.only.split(","): continue
        for i, a in enumerate(args):
            if ARGS.n and str(i) not in ARGS.n.split(","): continue
            seed = name.split("_")[0].rstrip("SB"); render(name, i, fn(random.Random(f"{seed}{i}"), **a, **more), ARGS.px // 2 if "_" in name else ARGS.px, ARGS.out, s, cam, mt)
