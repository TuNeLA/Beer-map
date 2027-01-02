# The signs of the feast days that STAND on the map (and the same picture on the card of the day): star, goat, candles, semla.
# ART-STYLE part 3: real bodies on their own feet, no plate, no lamps round them. Units: the box of js/mapobj.js (130 x 130), ground = 0.
# python signs.py <out dir> <px per unit> <samples> name ...      box of each picture: BOX (y down, the ground at 0)
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import winter as Wn
from winter import sph, tube, act, paint, brass, facet
BOX = [-75, -130, 150, 152]; ELEV = 12
STRAW = ("#f0cf7c", "#e3b859", "#f7dd98", "#d9ab4c", "#edc870"); CACHE = {}


def smat(c, **k):   # one material for each paint
    if c not in CACHE: CACHE[c] = mat("p", c, k.pop("rough", 0.45), coat=k.pop("coat", 0.2), **k)
    return CACHE[c]
def lathe(prof, m, n=96, wave=None, at=(0, 0, 0), caps=True, soft=True):   # a turned body: prof = [(radius, height), ...] from below to above. caps=False: a ring
    p = crom([(r, z, 0) for r, z in prof], 90)[:, :2] if soft else np.array(prof, float); a = np.linspace(0, TAU, n, endpoint=False); P = np.stack([np.stack([r * (1 + (wave(x, z) if wave else 0)) * np.array([math.sin(x), -math.cos(x)]) for x in a]) for r, z in p]); Z = np.repeat(p[:, 1][:, None], n, 1)[:, :, None]
    V, F = grid(np.concatenate([P, Z], 2) + np.array(at), cap0=caps, cap1=caps); return mesh("lathe", V, F, m)
def ground():   # the soft short shadow on the street
    bpy.ops.mesh.primitive_plane_add(size=900, location=(0, 0, 0)); p = act(); p.is_shadow_catcher = True
    for o in list(bpy.data.objects):   # only the lamp at the upper left makes a shadow on the street (one light, one shadow)
        if o.type == "LIGHT" and o.name != "key": c = bpy.data.collections.new("no-" + o.name); c.objects.link(p); o.light_linking.receiver_collection = c; c.collection_objects[0].light_linking.link_state = "EXCLUDE"
def turn(deg, at=(0, 0, 0), sc=1.0):   # all that stands here turns round its foot
    e = bpy.data.objects.new("turn", None); bpy.context.collection.objects.link(e)
    for o in list(bpy.data.objects):
        if o.type in ("MESH", "CURVE", "CURVES") and o.parent is None: o.parent = e
    e.rotation_euler = (0, 0, math.radians(deg)); e.location = at; e.scale = (sc, sc, sc)


# ---------- straw ----------
def bundle(line, R, w=1.25, twist=0.5, seed=0, steps=40, ends=(1, 1)):   # a bundle of straw along a line. R = its radius at each point of the line
    g = np.random.default_rng(seed + 11); C = crom(line, steps); T, N, B = frames(C, (0, -1, 0)) if abs((C[-1] - C[0])[1]) < np.linalg.norm(C[-1] - C[0]) * 0.9 else frames(C, (1, 0, 0)); t = np.linspace(0, 1, steps); rr = np.interp(t, np.linspace(0, 1, len(R)), R); mx = float(max(R)); k = 0
    for q in (1.0, 0.62, 0.25):
        cnt = max(3, int(TAU * mx * q / (2 * w) * (1.16 if q == 1 else 0.9)))
        for i in range(cnt):
            a = TAU * i / cnt + t * twist * TAU + g.normal() * 0.05; rad = np.maximum(0, rr * q - w * 0.55) * (1 + 0.05 * g.normal()); P = C + (N * np.cos(a)[:, None] + B * np.sin(a)[:, None]) * rad[:, None]; u0, u1 = (int(g.integers(0, 2)) if ends[0] else 0), steps - (int(g.integers(0, 2)) if ends[1] else 0)
            ww = w * (0.85 + 0.3 * g.random()) * np.clip(rr / mx, 0.45, 1) ** 0.6; tube([tuple(p) for p in P[u0:u1]], list(ww[u0:u1]), smat(STRAW[int(g.integers(0, 5))], spec=0.4), 2); k += 1
    return C, T, rr
def band(b, u, w=3.2, c="#c8202c", fat=1.1):   # a red cloth band round a bundle at the place u (0..1)
    C, T, rr = b; i = int(u * (len(C) - 1)); q = Vector(tuple(T[i])).to_track_quat("Z", "Y"); prof = [(0.0, -w), (fat * 0.8, -w * 0.9), (fat, -w * 0.3), (fat, w * 0.3), (fat * 0.8, w * 0.9), (0.0, w)]; n = 48; V = [(math.cos(TAU * j / n) * (rr[i] * 1.03 + d), math.sin(TAU * j / n) * (rr[i] * 1.03 + d), z) for d, z in prof for j in range(n)]
    F = [(k * n + j, k * n + (j + 1) % n, (k + 1) * n + (j + 1) % n, (k + 1) * n + j) for k in range(len(prof) - 1) for j in range(n)]; M = np.array(q.to_matrix()); o = mesh("band", np.array(V) @ M.T + C[i], F, smat(c, rough=0.55, sheen=0.4, coat=0.05)); return o


def goat(legs=38.0, fat=15.0, horn=1.12, yaw=24, neck=0.94, long=0.96, wheels=False):
    # the Christmas goat of straw: bundles with red bands, long horns that go back over it, a beard, a bow
    L = long; s = {}; z0 = legs + 6.0 + (7 if wheels else 0); base = 7.0 if wheels else 0.6
    s["body"] = bundle([(-25 * L, 0, z0 + 1), (-8 * L, 0, z0 - 0.5), (12 * L, 0, z0 - 0.5), (31 * L, 0, z0 + 2)], (fat * 0.94, fat, fat * 1.02, fat * 0.92), 1.35, 0.06, 1)
    for k, (x, y, dx) in enumerate(((-18, -8, -5), (-18, 8, -5), (24, -8, 5), (24, 8, 5))): b = bundle([(x * L, y, z0 - 3), (x * L + dx * 0.4, y * 1.12, z0 * 0.5), (x * L + dx, y * 1.25, base)], (5.4, 5.0, 5.6), 1.2, 0.05, 20 + k); band(b, 0.90, 2.2); band(b, 0.50, 1.7)
    n_ = bundle([(-17 * L, 0, z0 - fat * 0.9), (-24 * L, 0, z0 + 2), (-30 * L, 0, z0 + 19 * neck), (-35 * L, 0, z0 + 34 * neck)], (fat * 0.72, fat * 0.84, 8.6, 7.0), 1.3, 0.04, 3); hz = z0 + 36 * neck; hx = -34 * L
    h_ = bundle([(hx + 5, 0, hz + 2), (hx - 6, 0, hz - 0.5), (hx - 21, 0, hz - 10)], (6.6, 7.2, 4.3), 1.2, 0.04, 4); band(h_, 0.80, 1.5)
    for y in (-1, 1):
        b = bundle([(hx + 2, y * 3.2, hz + 4), (hx + 5, y * 5, hz + 19 * horn), (hx + 20, y * 8, hz + 31 * horn), (hx + 39, y * 10.5, hz + 27 * horn), (hx + 51, y * 11.5, hz + 12 * horn), (hx + 47, y * 11.5, hz + 1 * horn), (hx + 39, y * 11, hz + 3 * horn)], (4.4, 4.2, 3.7, 3.2, 2.6, 2.0, 1.2), 1.1, 0.5, 30 + y, 54); [band(b, u, 1.6) for u in (0.14, 0.34, 0.54)]
        bundle([(hx + 1, y * 5, hz + 0.5), (hx + 6, y * 12, hz + 1.5), (hx + 9, y * 19, hz - 1.5)], (1.2, 3.0, 0.7), 0.9, 0.1, 40 + y)
        sph((hx - 7.5, y * 6.6, hz + 1.6), 1.7, smat("#1b2340", rough=0.25))
    g = np.random.default_rng(8)
    for i in range(20): a = np.array([hx - 15 + 5 * g.random(), (g.random() - 0.5) * 5, hz - 11]); tube([tuple(a), tuple(a + np.array([-1.5 + g.normal(), g.normal(), -9])), tuple(a + np.array([-0.5 + 1.5 * g.normal(), g.normal() * 1.5, -17 - 4 * g.random()]))], (1.0, 0.9, 0.45), smat(STRAW[i % 5]), 2)   # the beard
    for i in range(22): a = np.array([30 * L, (g.random() - 0.5) * 7, z0 + 7]); d = np.array([0.55 + 0.35 * g.random(), g.normal() * 0.25, 1.0]); d /= np.linalg.norm(d); tube([tuple(a), tuple(a + d * 9), tuple(a + d * (17 + 5 * g.random()) + np.array([2.5, 0, -1]))], (1.1, 1.0, 0.5), smat(STRAW[i % 5]), 2)   # the tail
    [band(s["body"], u, 2.4) for u in (0.24, 0.50, 0.77)]; band(n_, 0.66, 2.6, fat=1.5); Wn.bow(np.array([-30.5 * L - 4, -10.5, z0 + 15 * neck]), smat("#c8202c", rough=0.5), 12)
    if wheels:
        bpy.ops.mesh.primitive_cube_add(size=1, location=(3, 0, 5.4)); o = act(); o.scale = (78 * L, 30, 3.4); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.data.materials.append(paint("#1f6b4a")); q = o.modifiers.new("b", "BEVEL"); q.width = 1.4; q.segments = 3
        for x in (-28, 34):
            for y in (-16.5, 16.5): bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=5.2, depth=3.2, location=(x, y, 5.2), rotation=(math.pi / 2, 0, 0)); act().data.materials.append(paint("#c8202c")); q = act().modifiers.new("b", "BEVEL"); q.width = 0.8; q.segments = 3
    turn(yaw, (4, 0, 0))


def paperstar(c, k=1.0, light=0.0):   # the star of the hat (winter.py star), any size
    c = np.array(c, float); gold = mat("goldpaper", "#f6b83c", 0.34, metal=0.85, emission=("#ffb02e", light) if light else None); red = mat("redpaper", "#c8202c", 0.5, coat=0.2); white = mat("wpaper", "#fff3da", 0.6)
    def points(n, R, r, d, rot_, m, y=0.0, back=-3.0, at=c):
        V, F = [tuple(at + np.array([0, y - d, 0]) * k), tuple(at + np.array([0, y - back, 0]) * k)], []
        for i in range(2 * n): a = math.radians(rot_ + i * 180 / n); q = R if i % 2 == 0 else r; V.append(tuple(at + np.array([q * math.sin(a), y, q * math.cos(a)]) * k))
        for i in range(2 * n): F += [(0, 2 + i, 2 + (i + 1) % (2 * n)), (1, 2 + (i + 1) % (2 * n), 2 + i)]
        return facet(V, F, m)
    points(8, 23.5, 11.6, 6.6, 22.5, red, 2.5); points(4, 23.4, 12, 8.6, 45, gold, 1.0); points(4, 31.5, 10.4, 10.5, 0, gold, -1.0)
    bpy.ops.mesh.primitive_torus_add(major_radius=8.6 * k, minor_radius=1.7 * k, major_segments=64, minor_segments=16, location=tuple(c + np.array([0, -9.5, 0]) * k), rotation=(math.pi / 2, 0, 0)); act().data.materials.append(red); bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=8.4 * k, depth=3 * k, location=tuple(c + np.array([0, -8.5, 0]) * k), rotation=(math.pi / 2, 0, 0)); act().data.materials.append(mat("green", "#14613f", 0.45, coat=0.2)); points(8, 7.0, 3.2, 2.2, 0, white, at=c + np.array([0, -10.2, 0]) * k)
    for i in range(4): a = math.radians(90 * i); sph(c + np.array([31.5 * math.sin(a), -1, 31.5 * math.cos(a)]) * k, 2.7 * k, white)
def ribbon(p0, pts, width, col, wave=2.2, seed=0):   # a silk ribbon that hangs and turns
    C = crom([p0] + pts, 60); m = smat(col, rough=0.36, sheen=0.5); V = []; t = np.linspace(0, 1, 60)
    for i, p in enumerate(C): a = seed + 5.5 * t[i]; d = np.array([math.cos(a * 0.55) * 0.9, math.sin(a * 0.55) * 0.9 - 0.25, 0.18]); d /= np.linalg.norm(d); w = width * (1 - 0.12 * t[i]); q = p + np.array([0, wave * math.sin(a * 1.7), 0]); V += [tuple(q - d * w / 2), tuple(q), tuple(q + d * w / 2)]
    F = [(3 * i + j, 3 * i + 1 + j, 3 * i + 4 + j, 3 * i + 3 + j) for i in range(59) for j in range(2)]; o = mesh("rib", V, F, m, sub=1); q = o.modifiers.new("t", "SOLIDIFY"); q.thickness = 0.6


def star(k=1.32, foot="#c8202c", stripes=True):
    # the star of the star singers on its pole: a turned foot, a painted pole, two ribbons
    room(ELEV); zc = 82.0; red, cream = paint(foot), paint("#fff1d6")
    lathe([(0.1, 0), (17, 0.2), (19, 2.6), (17.5, 5), (11, 6.8), (6.4, 9.5), (5.2, 13), (6.6, 16), (4.6, 19), (0.1, 19.4)], red); lathe([(14.6, 5.5), (16.2, 5.9), (16.2, 6.5), (14.6, 7.0)], cream)
    n, nz = 48, 150; z = np.linspace(17, zc - 20, nz); V = [(3.1 * math.sin(TAU * j / n), -3.1 * math.cos(TAU * j / n), float(h)) for h in z for j in range(n)]; F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(nz - 1) for j in range(n)]; o = mesh("pole", V, F, cream); o.data.materials.append(red)
    if stripes: o.data.polygons.foreach_set("material_index", np.array([int(((i / nz) * 5.0 + j / n) % 1 < 0.42) for i in range(nz - 1) for j in range(n)], np.int32))
    sph((0, 0, zc - 41.5), 4.6, brass()); paperstar((0, -5, zc), k)
    ribbon((-3, -5, zc - 40), [(-14, -8, zc - 49), (-20, -7, zc - 62), (-29, -8, zc - 72)], 9.5, "#d2232f", seed=0.3); ribbon((3, -5, zc - 40), [(13, -8, zc - 50), (21, -7, zc - 61), (31, -8, zc - 70)], 9.5, "#fff1d6", seed=1.5)


def flame(c, h=11.0):   # a flame: bright inside, orange at the edge
    for k_, col, pw, y in ((1.0, "#ff8a1c", 1.15, 0.0), (0.66, "#ffd257", 1.5, -3.2), (0.38, "#fff3cf", 1.4, -5.4)): lathe([(0.05, 0), (3.3 * k_, h * 0.2 * k_ + 0.5), (3.1 * k_, h * 0.38 * k_), (1.5 * k_, h * 0.72 * k_), (0.05, h * 1.12 * k_)], mat("fl", "#000000", 0.5, spec=0, emission=(col, pw)), 32, at=(c[0], c[1] + y, c[2]))


def candles(n=7, tall=42.0, wax="#fff0d0"):
    # candles of a church in a brass bowl with sand
    room(ELEV, card=(10, 20, 0.6)); b = brass("#f2b136", 0.3); out = []
    lathe([(0.1, 0), (22, 0.3), (24, 2.4), (21, 4.6), (12, 7), (6.5, 11), (5.4, 15), (8.4, 18.4), (5.6, 21.6), (7.5, 24.5), (22, 27.5), (36, 34), (41, 42), (42.5, 47), (40.2, 47.4), (38, 43.5)], b); lathe([(0.1, 41), (20, 42.6), (39.0, 42.2), (39.2, 40)], mat("sand", "#e8d2a6", 0.95, bump=(1.6, 0.6, 0.6)))
    P = [(0, 4, 1.0), (-15, 1, 0.86), (15, 1, 0.9), (-27, 7, 0.72), (27, 7, 0.68), (-8, -12, 0.70), (9, -13, 0.62)][:n]
    for i, (x, y, k_) in enumerate(P): h = tall * k_; lathe([(0.1, 0), (3.5, 0.05), (3.35, h * 0.5), (3.2, h - 1.4), (2.8, h - 0.4), (1.6, h - 0.1), (0.1, h - 0.7)], mat("wax", wax, 0.5, sss=0.5, emission=("#ffc070", 0.10)), 32, at=(x, y, 41.5), soft=False); tube([(x, y, 41.5 + h - 0.5), (x, y, 41.5 + h + 2.2)], 0.4, smat("#1b2340")); flame((x, y, 41.5 + h + 1.2)); out.append((x, y, 41.5 + h + 6))
    return out


def semla(tri=True, plate=True):
    # the whole bun of Fat Tuesday: bun, piped cream, a lid with icing sugar
    z0 = 6.5 if plate else 0.3; bun = mat("bun", "#b9692a", 0.6, sss=0.1, spec=0.35, coat=0.12, bump=(0.35, 0.25, 0.8)); pale = mat("crumb", "#f0cd94", 0.85, sss=0.25, bump=(0.9, 0.5, 0.7)); cream = mat("cream", "#fff3dd", 0.55, sss=0.35, spec=0.3); sugar = mat("sugar", "#ffffff", 0.95, sss=0.2)
    if plate: lathe([(0.1, 0.2), (30, 0.2), (33, 1.2), (48, 4.6), (62, 7.4), (63.4, 8.6), (62, 9.2), (47, 6.8), (33, 4.4), (0.1, 4.2)], mat("plate", "#fbf7ee", 0.25, coat=0.5)); lathe([(54.5, 8.35), (56.0, 8.75), (59.0, 9.35), (59.8, 9.3)], paint("#2b4aa0"), caps=False)
    lathe([(0.1, z0 - 2), (30, z0 - 1.8), (43, z0 + 3), (47.5, z0 + 13), (45.5, z0 + 23), (41, z0 + 28), (0.1, z0 + 28.5)], bun, 120, lambda a, z: 0.012 * math.sin(3 * a + 1) + 0.008 * math.sin(5 * a)); lathe([(0.1, z0 + 27.5), (38, z0 + 28.4), (41.5, z0 + 28), (42.5, z0 + 26.5)], pale)
    n = 15
    for i in range(n * 2):
        a = TAU * i / (n * 2); R_ = 34.0 if i % 2 else 30.0; c = np.array([R_ * math.sin(a), -R_ * math.cos(a), z0 + 28]); V = []; nu, nv = 48, 26
        for j in range(nv):
            t = j / (nv - 1); rr = 10.4 * (1 - t) ** 0.62 * (0.75 + 0.25 * min(1, t * 6)); z = 16.5 * t
            for k in range(nu): b = TAU * k / nu; q = rr * (1 + 0.16 * math.cos(6 * (b - t * 2.6 - i))); V.append(tuple(c + np.array([q * math.cos(b), q * math.sin(b), z]) + np.array([-math.sin(a), math.cos(a), 0]) * t * 3.0))
        F = [(j * nu + k, j * nu + (k + 1) % nu, (j + 1) * nu + (k + 1) % nu, (j + 1) * nu + k) for j in range(nv - 1) for k in range(nu)]; mesh("swirl", V, F, cream)
    lathe([(0.1, z0 + 26), (30, z0 + 27), (33, z0 + 33), (28, z0 + 40), (0.1, z0 + 41)], cream)
    M = rot("Y", 5) @ rot("X", 6); nv, nu = 70, 150; t = np.linspace(0, 1, nv)[:, None]; a = np.linspace(0, TAU, nu, endpoint=False)[None, :]; ang = t * math.pi / 2; tr = 1 + (0.07 if tri else 0.012) * np.cos(3 * (a + 0.52)); r = 34.5 * np.cos(ang) ** 0.66 * tr; z = z0 + 43 + 23 * np.sin(ang) ** 0.85; P = np.stack([r * np.sin(a), -r * np.cos(a), np.broadcast_to(z, (nv, nu)).copy()], 2); low = np.stack([31.0 * tr * np.sin(a), -31.0 * tr * np.cos(a), np.full_like(a, z0 + 40.0)], 2); c0 = np.array([0, 0, z0 + 43]); P = (np.concatenate([low, P], 0) - c0) @ M.T + c0; V, F = grid(P, cap0=True, cap1=True); lid = mesh("lid", V, F, bun, sub=1)
    p_, n_ = surface(lid, 26000, seed=2); g = np.random.default_rng(3); up = n_[:, 2]; keep = (up > 0.30) & (g.random(len(up)) < np.clip((up - 0.3) * 1.5, 0, 1) * np.clip(0.9 + 0.5 * vnoise(p_, 0.13, 4)[:, 0], 0.12, 1)); p_, n_ = p_[keep], n_[keep]; bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0, location=(0, 0, -900)); ico = act(); bv = np.array([v.co for v in ico.data.vertices]); bf = np.array([list(f.vertices) for f in ico.data.polygons])
    mesh("dust", np.concatenate([bv * (0.4 + 0.55 * g.random()) * np.array([1, 1, 0.7]) + p + q * 0.15 for p, q in zip(p_, n_)]), np.concatenate([bf + i * len(bv) for i in range(len(p_))]), sugar)


IDEAS = {"goat1": lambda: goat(), "goat2": lambda: goat(legs=32, fat=16, horn=1.15, neck=0.85), "goat3": lambda: goat(yaw=48), "goat4": lambda: goat(wheels=True, legs=38), "goat5": lambda: goat(legs=36, fat=15, horn=1.3, yaw=12, long=0.86), "goat6": lambda: goat(yaw=70, legs=38, fat=15),
         "star1": lambda: star(), "star2": lambda: star(1.45, "#1f4fa0"), "candles1": lambda: candles(), "candles2": lambda: candles(3, 50), "semla1": lambda: semla(), "semla2": lambda: semla(False), "semla3": lambda: semla(True, False)}
if __name__ == "__main__":
    out, px, smp = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for n in sys.argv[4:]: t = time.time(); CACHE.clear(); reset(smp); light(); camera(BOX, px, ELEV); (IDEAS.get(n) or globals()[n])(); ground(); render(out + "/" + n + ".png"); print("done", n, round(time.time() - t, 1), flush=True)
