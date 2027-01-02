# The Christmas tree of the town (js/seasonart.js tree, treedown): a spruce with needles, painted wooden balls, a brass star, gifts.
# python xmastree.py <out dir> <px per unit> <samples> tree|treedown   box: BOX. Also writes lamps.json: where the lamps are in the picture (0..1)
import sys, os, time, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import winter as Wn, hats as Hh
BOX = [-45, -124, 90, 137]; BOXD = [-72, -66, 144, 77]   # BOXD: it lies in the street (Tjugondag Knut)
H, RAD = 100.0, 36.0


def spruce(g, lean=None):
    # branches in rings; each hangs a little and lifts its tip. Returns the tips (for lamps and balls)
    bark = mat("bark", "#5a3a22", 0.9); cols = ["#2a8049", "#379a59", "#1f6b3c"]; L_, N_, tips, twigs = [[], [], []], [[], [], []], [], []
    Wn.tube([(0, 0, 0), (0, 0, H * 0.96)], [3.4, 0.6], bark, 4); n = 168
    for i in range(n):
        t = (i / (n - 1)) ** 0.86; z = 15 + (H - 19) * t; a = i * 2.39996 + g.normal() * 0.12; R_ = RAD * (1 - t) ** 0.88 * (0.93 + 0.11 * g.random()) + 3.0; s = np.linspace(0, 1, 9); r = R_ * s; zz = z - R_ * 0.34 * s ** 1.1 * (1 - 0.35 * t) + R_ * 0.16 * s ** 3; P = np.stack([r * np.cos(a), r * np.sin(a), zz], 1)
        tips.append((P[-1], a, t, R_)); m = int(70 + 15 * R_); u = g.random(m) ** 0.8; q = np.stack([np.interp(u, s, P[:, k]) for k in range(3)], 1); d = P[-1] - P[0]; d /= np.linalg.norm(d); rnd = g.normal(size=(m, 3)); nn = d[None, :] * 0.75 + rnd * 0.62; nn[:, 2] += 0.10; nn /= np.linalg.norm(nn, axis=1)[:, None]; side = np.cross(d, (0, 0, 1)); w = (1 - u) ** 0.7 * R_ * 0.20 + 0.8; q = q + side[None, :] * (g.normal(size=m) * w * 0.55)[:, None]; k = i % 3; L_[k].append(q); N_[k].append(nn); twigs.append(P)
    for k in range(3): strands("needles%d" % k, np.concatenate(L_[k]), np.concatenate(N_[k]), 4.3, 0.34, hairmat("nd%d" % k, cols[k], trans=0.22), seg=3, clump=0.35, clump_scale=0.3, jitter=0.35, var=0.35, seed=5 + k, tip=0.35)
    sn, k_ = [], 0; gr = np.random.default_rng(9)   # a little snow on the outer half of the branches: the dark green stands out from the blue map
    for P in twigs: m = 20; u = 0.62 + 0.40 * gr.random(m); q = np.stack([np.interp(u, np.linspace(0, 1, 9), P[:, k]) for k in range(3)], 1) + gr.normal(size=(m, 3)) * np.array([1.0, 1.0, 0.5]) + np.array([0, 0, 1.9]); sn.append(q)
    sn = np.concatenate(sn); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0, location=(0, 0, -900)); ico = bpy.context.object; bv = np.array([v.co for v in ico.data.vertices]); bf = np.array([list(f.vertices) for f in ico.data.polygons]); mesh("snow", np.concatenate([bv * (0.45 + 0.55 * gr.random()) * np.array([1.3, 1.3, 0.8]) + q for q in sn]), np.concatenate([bf + i * len(bv) for i in range(len(sn))]), mat("snow", "#ffffff", 0.9, sss=0.3, emission=("#dfeaff", 0.08)))
    for k in range(0, n, 2): Wn.tube([tuple(p) for p in twigs[k]], np.linspace(0.7, 0.25, 9), bark, 2)
    return tips


def deco(g, tips, lamps=True):
    red, cream, br = Wn.paint("#d2232f", rough=0.28, coat=0.5), Wn.paint("#fff1d6", rough=0.35), Wn.brass(); lamp = mat("lamp", "#fff0c8", 0.3, emission=("#ffd98a", 3.2 if lamps else 0.0)); out = []
    front_ = [(p, a, t, r) for p, a, t, r in tips if p[1] < 0.35 * r and t < 0.95]
    for k, (p, a, t, r) in enumerate(front_):
        if k % 2 == 0: q = p + np.array([0, -1.2, 1.0]); Wn.sph(q, 1.15, lamp, 16); out.append(q)
        elif k % 4 == 1: Wn.sph(p + np.array([0, -1.0, -3.2]), 2.9 - 0.8 * t, (red, br, red, cream)[(k // 4) % 4], 28)
    return out


def star(c, sc=1.0, rt=0.0):
    br = mat("star", "#ffc640", 0.28, metal=0.8, coat=0.2, emission=("#ffb52e", 0.22)); R_ = rot("Y", rt); V, F = [np.array([0, -3.2, 0]), np.array([0, 2.4, 0])], []
    for i in range(10): a = math.pi * i / 5; q = 9.6 if i % 2 == 0 else 4.3; V.append(np.array([q * math.sin(a), 0, q * math.cos(a)]))
    for i in range(10): F += [(0, 2 + i, 2 + (i + 1) % 10), (1, 2 + (i + 1) % 10, 2 + i)]
    mesh("star", np.array(V) * sc @ R_.T + np.array(c), F, br, smooth=False)


def gift(c, s, col, rib, turn):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(c[0], c[1], s[2] / 2)); o = Wn.act(); o.scale = s; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.rotation_euler = (0, 0, math.radians(turn)); o.data.materials.append(Wn.paint(col, rough=0.5)); b = o.modifiers.new("b", "BEVEL"); b.width = 0.8; b.segments = 3; m = mat("rb", rib, 0.45, sheen=0.4)
    for sx, sy in ((s[0] * 1.03, 2.2), (2.2, s[1] * 1.03)): bpy.ops.mesh.primitive_cube_add(size=1, location=(c[0], c[1], s[2] / 2 + 0.15)); r = Wn.act(); r.scale = (sx, sy, s[2] * 1.03); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); r.rotation_euler = (0, 0, math.radians(turn)); r.data.materials.append(m)
    Wn.bow(np.array([c[0], c[1] - 1, s[2] + 1.6]), m, 4.6)


def project(P, elev):   # a point → its place in the picture, 0..1 (x right, y down)
    e = math.radians(elev); return [round((P[0] - BOX[0]) / BOX[2], 3), round((-(P[1] * math.sin(e) + P[2] * math.cos(e)) - BOX[1]) / BOX[3], 3)]


if __name__ == "__main__":
    out, px, smp = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for n in sys.argv[4:]:
        t = time.time(); reset(smp); light(); room(10, card=(10, 20, 0.6)); camera(BOX if n == "tree" else BOXD, px, 10 if n == "tree" else 18); g = np.random.default_rng(4); tips = spruce(g); lit = n == "tree"; L = deco(g, tips, lit)
        if lit: star((0, -1, H + 4)); gift((-16, -41, 0), (15, 12, 11.5), "#d2232f", "#ffd877", 14); gift((15, -42, 0), (13, 11, 9.5), "#2f6fd6", "#fff1d6", -12); gift((0, -47, 0), (9.5, 9, 7.5), "#fff1d6", "#d2232f", 6); json.dump([project(p, 10) for p in L], open(out + "/lamps.json", "w"))
        else:   # thrown out on the 13th: it lies on its side, the star fell off, the lamps are out
            e = bpy.data.objects.new("turn", None); bpy.context.collection.objects.link(e)
            for o in list(bpy.data.objects):
                if o.type in ("MESH", "CURVE", "CURVES") and o.parent is None: o.parent = e
            e.rotation_euler = (math.radians(-6), math.radians(82), 0); e.location = (-52, 0, 15.5); star((58, -20, 5), 0.95, 24); bpy.ops.mesh.primitive_plane_add(size=900, location=(0, 0, 0)); bpy.context.object.is_shadow_catcher = True
            P = np.stack([-40 + 85 * g.random(420), -26 + 18 * g.normal(size=420), np.full(420, 0.3)], 1); N = g.normal(size=(420, 3)) * np.array([1, 1, 0.1]); N /= np.linalg.norm(N, axis=1)[:, None]; strands("fallen", P, N, 3.6, 0.36, hairmat("nf", "#2a8049"), seg=3, clump=0, jitter=0.1)
        render(out + "/" + n + ".png"); print("done", n, round(time.time() - t, 1), "lamps", len(L), flush=True)
