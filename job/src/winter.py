# The other hats of the winter, real 3D in button units (see kit.py, hats.py): star, goat, beanie, party, semla, hearts, easter.
# python winter.py <out dir> <px per unit> <samples> name ...        box of each picture: BOXES
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import hats as Hh

SNOW = False   # tried: snow on the knitted hat looks like noise beside the white stitches
BOXES = {"star": [-62, -128, 124, 112], "goat": [-62, -122, 124, 114], "beanie": [-62, -112, 124, 98], "party": [-62, -134, 124, 118], "semla": [-62, -114, 124, 100], "hearts": [-62, -112, 124, 98], "easter": [-62, -106, 124, 92], "lion": [-62, -126, 124, 112], "cap": [-62, -96, 124, 82], "crown": [-62, -92, 124, 78], "leaves": [-62, -98, 124, 84]}
ELEV = {"star": 8, "goat": 8, "beanie": 8, "party": 8, "semla": 12, "hearts": 8, "easter": 14, "lion": 8, "cap": 12, "crown": 9, "leaves": 9}


def act(): return bpy.context.object
def sph(c, r, m, seg=40, sc=None, rt=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=tuple(map(float, c))); o = act(); bpy.ops.object.shade_smooth(); o.data.materials.append(m)
    if sc: o.scale = sc
    if rt: o.rotation_euler = tuple(math.radians(x) for x in rt)
    return o
def tube(pts, r, m, res=3, cyc=False, r2=None):   # a round line. r = one number, or one for each point
    c = bpy.data.curves.new("t", "CURVE"); c.dimensions = "3D"; c.bevel_depth = 1.0; c.bevel_resolution = res; c.use_fill_caps = True; s = c.splines.new("POLY"); s.points.add(len(pts) - 1); s.use_cyclic_u = cyc
    R = r if hasattr(r, "__len__") else [r] * len(pts)
    for p, q, k in zip(s.points, pts, R): p.co = (*map(float, q), 1); p.radius = float(k)
    o = bpy.data.objects.new("t", c); bpy.context.collection.objects.link(o); c.materials.append(m); return o
def head(a, lat, r=50.4):   # a point on the button: a = degrees round (0 = to the eye, 90 = right), lat = degrees up
    a, l = math.radians(a), math.radians(lat); return np.array([r * math.sin(a) * math.cos(l), -r * math.cos(a) * math.cos(l), r * math.sin(l)])
def facet(pts, F, m, name="f"): return mesh(name, pts, F, m, smooth=False)
def vcol(o, C):   # a colour for each corner point
    a = o.data.color_attributes.new("Col", "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.asarray(C, np.float32).reshape(-1)); return o
def vmat(name, rough=0.9, **k):   # a material that takes the colour of the points
    m = mat(name, "#ffffff", rough, **k); nt = m.node_tree; p = [n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"][0]; c = nt.nodes.new("ShaderNodeVertexColor"); c.layer_name = "Col"; nt.links.new(c.outputs[0], p.inputs["Base Color"]); return m
def paint(c, **k): return mat("paint", c, k.pop("rough", 0.42), coat=k.pop("coat", 0.22), **k)
def brass(c="#f2b136", r=0.27): return mat("brass", c, r, metal=1.0)


def star():
    # the star of the star singers: folded paper, every point has a light and a dark side; on a stick with silk ribbons
    room(ELEV["star"]); c = np.array([0, -4, 88.0]); gold = mat("goldpaper", "#f6b83c", 0.34, metal=0.85); red = mat("redpaper", "#c8202c", 0.5, coat=0.2); white = mat("wpaper", "#fff3da", 0.6)
    def points(n, R, r, d, rot_, m, y=0.0, back=-3.0):
        V, F = [tuple(c + np.array([0, y - d, 0])), tuple(c + np.array([0, y - back, 0]))], []
        for i in range(2 * n): a = math.radians(rot_ + i * 180 / n); q = R if i % 2 == 0 else r; V.append(tuple(c + np.array([q * math.sin(a), y, q * math.cos(a)])))
        for i in range(2 * n): F += [(0, 2 + i, 2 + (i + 1) % (2 * n)), (1, 2 + (i + 1) % (2 * n), 2 + i)]
        return facet(V, F, m)
    points(8, 23.5, 11.6, 6.6, 22.5, red, 2.5); points(4, 22.4, 12, 8.6, 45, gold, 1.0); points(4, 30.5, 10.4, 10.5, 0, gold, -1.0)   # 30.5: at 360 px the left point must stay free of Annat
    bpy.ops.mesh.primitive_torus_add(major_radius=8.6, minor_radius=1.7, major_segments=64, minor_segments=16, location=tuple(c + np.array([0, -9.5, 0])), rotation=(math.pi / 2, 0, 0)); act().data.materials.append(red); bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=8.4, depth=3, location=tuple(c + np.array([0, -8.5, 0])), rotation=(math.pi / 2, 0, 0)); act().data.materials.append(mat("green", "#14613f", 0.45, coat=0.2)); c2 = c.copy(); c = c + np.array([0, -10.2, 0]); points(8, 7.0, 3.2, 2.2, 0, white); c = c2
    for i in range(4): a = math.radians(90 * i); sph(c + np.array([30.5 * math.sin(a), -1, 30.5 * math.cos(a)]), 2.6, white)
    wood = mat("stick", "#8a5527", 0.6, coat=0.1); tube([(0, -2, 46), (0, -3, 64)], 2.3, wood)
    # the gold cap of the ball, ribbons to both sides
    b = brass(); n = 72; V, F = [], []
    for j, (r, z) in enumerate(((16.5, 44.6), (16.8, 46.5), (15.2, 52.5), (13.4, 55.2), (8, 56.6), (0.01, 57))):
        for i in range(n): a = TAU * i / n; q = r * (1 + (0.035 * math.cos(a * 18) if j < 4 else 0)); V.append((q * math.sin(a), -q * math.cos(a), z))
    F = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(5) for i in range(n)]; mesh("cap", V, F, b)
    for s, col in ((-1, "#d2232f"), (1, "#fff1d6")):   # red and cream: green on a green ball was lost
        m = mat("silk", col, 0.36, sheen=0.6, coat=0.2); V, F = [], []; N_ = 48
        for i in range(N_):
            t = i / (N_ - 1); k = 13.0 * (1 - 0.15 * t); p = head(s * (20 + 52 * t), 64 - 22 * t, 53.4 + 1.9 * math.sin(t * 8.5)); q = head(s * (20 + 52 * t), 64 - 22 * t - k, 52.4 + 1.9 * math.sin(t * 8.5 + 0.7)); V += [tuple(p), tuple((p + q) / 2 + np.array([0, -0.5, 0])), tuple(q)]
        F = [(3 * i + j, 3 * i + 1 + j, 3 * i + 4 + j, 3 * i + 3 + j) for i in range(N_ - 1) for j in range(2)]; o = mesh("rib", V, F, m, sub=1); k = o.modifiers.new("t", "SOLIDIFY"); k.thickness = 0.5


def goat():
    # the horns of the straw goat: bundles of straw that turn, red bands, straw ears, a tuft
    g = np.random.default_rng(5); st = vmat("straw", 0.55, coat=0.15, spec=0.4); red = mat("band", "#c8202c", 0.5, sheen=0.5, coat=0.1)
    cols = [srgb(c) for c in ("#f0cf7c", "#e3b859", "#f7dd98", "#d6a544", "#edc870")]
    def bundle(line, R, n=34, twist=1.1, thin=0.9, seed=0):   # line = middle of the bundle, R = its radius at each point
        C = crom(line, 46); T, N, B = frames(C, (0, -1, 0)); t = np.linspace(0, 1, 46); rr = np.interp(t, np.linspace(0, 1, len(R)), R)
        k = 0
        for ring_, cnt in ((1.0, 15), (0.55, 8)):
            for i in range(cnt):
                a = TAU * i / cnt + t * twist * TAU * 0.5 + g.normal() * 0.08; P = C + (N * np.cos(a)[:, None] + B * np.sin(a)[:, None]) * (rr * ring_)[:, None]; w = rr * (0.27 if cnt == 15 else 0.3)
                o = tube([tuple(p) for p in P], [max(0.25, x) for x in w], mat_for(cols[k % len(cols)]), 2); k += 1
        return C, T, rr
    cache = {}
    def mat_for(c):
        if c not in cache: cache[c] = mat("s", c, 0.5, coat=0.15, spec=0.45)
        return cache[c]
    def wrap(C, T, rr, u, w=3.4):   # a red band round the bundle
        i = int(u * 45); p, t_ = C[i], T[i]; q = Vector(tuple(t_)).to_track_quat("Z", "Y"); bpy.ops.mesh.primitive_torus_add(major_radius=rr[i] * 1.12, minor_radius=1.0, major_segments=40, minor_segments=12, location=tuple(p)); o = act(); o.rotation_euler = q.to_euler(); o.scale = (1, 1, w / 1.9); o.data.materials.append(red); bpy.ops.object.shade_smooth()
    for s in (-1, 1):
        L = [(s * 9, -3, 44), (s * 16, -4, 62), (s * 25, -5, 82), (s * 24, -7, 101), (s * 12, -9, 108), (s * 4.5, -11, 100), (s * 7.5, -12, 90), (s * 13, -13, 91)]
        C, T, rr = bundle(L, (7.4, 7.0, 6.2, 5.2, 4.2, 3.2, 2.3, 1.4)); [wrap(C, T, rr, u) for u in (0.20, 0.38, 0.56)]
        E = [(s * 24, -6, 42), (s * 36, -9, 45), (s * 47, -10, 46), (s * 57, -9, 42)]; bundle(E, (2.4, 4.4, 4.0, 0.6), twist=0.3)
    for i in range(150):   # the straw cap: from the top of the head down to the rope
        a = TAU * i / 150 + g.normal() * 0.02; t = np.linspace(0, 1, 9); rr = 33.5 * t; z = np.sqrt(np.maximum(0, 51.6 ** 2 - rr ** 2)) + 0.8 * g.random(); tube([(q * math.sin(a + 0.25 * math.sin(3 * u)), -q * math.cos(a + 0.25 * math.sin(3 * u)), h) for q, h, u in zip(rr, z, t)], 1.05, mat_for(cols[i % 5]), 2)
    for i in range(17): a = (i - 8) * 8.5 + g.normal() * 3; l = 24 - abs(i - 8) * 1.3; b_ = np.array([(i - 8) * 1.1, -10 - g.random() * 3, 46]); d = np.array([math.sin(math.radians(a)), -0.25 - 0.2 * g.random(), math.cos(math.radians(a))]); tube([tuple(b_), tuple(b_ + d * l * 0.55), tuple(b_ + d * l + np.array([0, -2, -1.0]))], (0.9, 0.8, 0.45), mat_for(cols[i % 5]), 2)
    # the plaited rope round the head + a red bow
    n = 260
    for k in range(3): u = np.linspace(0, TAU, n, endpoint=False); ph = u * 26 + k * TAU / 3; r = 33.5 + 1.9 * np.cos(ph); z = 38.5 + 1.9 * np.sin(ph) * 1.3; tube([(a * math.sin(x), -a * math.cos(x), q) for a, x, q in zip(r, u, z)], 2.0, mat_for(cols[k]), 3, True)
    bow(np.array([0, -38.5, 41]), red, 8.5)


def bow(c, m, L):   # a small ribbon bow
    for s in (-1, 1):
        t = np.linspace(0, TAU, 40); x = s * (L * 0.5 - L * 0.5 * np.cos(t)); z = L * 0.34 * np.sin(t) * (0.4 + 0.6 * np.sin(t / 2)); V = []
        for a, b in zip(x, z): V += [tuple(c + np.array([a, -1.5, b * 1.1])), tuple(c + np.array([a, 2.2, b * 1.1]))]
        F = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(39)]; o = mesh("loop", V, F, m); k = o.modifiers.new("t", "SOLIDIFY"); k.thickness = 0.9
        tube([tuple(c), tuple(c + np.array([s * L * 0.35, -0.5, -L * 0.45])), tuple(c + np.array([s * L * 0.55, 0.5, -L * 0.95]))], (1.0, 1.5, 1.8), m, 3)
    sph(c + np.array([0, -1.6, 0]), 1.9, m)


def beanie():
    # a knitted winter hat: cream with navy stars (navy outside sank into the blue map: pn_edge 40 %), a ribbed navy cuff, a ball of yarn
    M = rot("Y", 7); nv, nu = 150, 264; N = 33; R = 20; z0, r0, hh = 38.0, 34.5, 47.0; t = np.linspace(0, 1, nv)[:, None]; a = np.linspace(0, TAU, nu, endpoint=False)[None, :]
    ang = t * math.pi / 2; r = r0 * 1.05 * np.cos(ang) ** 0.62 + 0.5; z = z0 + hh * np.sin(ang) ** 0.92; P = np.stack([r * np.sin(a), -r * np.cos(a), np.broadcast_to(z, (nv, nu)).copy()], 2); n = Hh.normals(P); n = np.where((n[:, :, :1] * P[:, :, :1] + n[:, :, 1:2] * P[:, :, 1:2]).mean() < 0, -n, n)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, 0], axis=0), axis=1))]; v = s / s[-1] * R; u = np.arange(nu) / nu * N; x = (u % 1) - 0.5; ax = np.abs(x); y = (v[:, None] + ax[None, :] * 1.15) % 1; leg = np.clip(1 - ((ax - 0.25) / 0.25) ** 2, 0, 1)[None, :]; h = leg ** 0.6 * np.clip(1 - (2 * y - 1) ** 2, 0, 1) ** 0.5
    row = np.floor(v[:, None] + ax[None, :] * 1.15).astype(int); col = (np.broadcast_to(np.floor(u).astype(int), (nv, nu)) + 5) % 11; CH = ["...........", ".....#.....", "..#..#..#..", "...#.#.#...", "....###....", ".#########.", "....###....", "...#.#.#...", "..#..#..#..", ".....#.....", "..........."]   # a star of 11 x 11 stitches
    pat = np.zeros((nv, nu), bool)
    for q in range(11): pat |= (row == q + 2) & np.array([c == "#" for c in CH[q]])[col]
    pat |= ((row == 0) | (row == 14)) & (np.broadcast_to(np.floor(u).astype(int), (nv, nu)) % 2 == 0); pat |= (row == 16)
    Q = P + n * ((h - 0.35) * 1.7 * np.clip((1 - t) * 7, 0.15, 1))[:, :, None]; Q[:, :, 0] += 0; V, F = grid(Q @ M.T, cap1=True); navy, cream = np.array(srgb("#fff0d4")), np.array(srgb("#2b4392")); C = np.where(pat[:, :, None], cream, navy).reshape(-1, 4); C = np.vstack([C, navy]); o = mesh("dome", V, F, vmat("yarn", 0.95, sheen=0.45, bump=(2.2, 0.35, 0.5), spec=0.2)); vcol(o, C)
    d = dict(z0=38.6, r0=33.2, tilt=7, nod=0); w = mat("cuff", "#2f4aa3", 0.95, sheen=0.45, bump=(2.2, 0.35, 0.5), spec=0.2); V, F = Hh.ring(d, 7.0, 1.42, 900, 36, lump=lambda a_, v_: 0.20 * (abs(np.cos(a_ * 18)) ** 0.75 - 0.5), out=-0.5); b = mesh("cuff", V, F, w); Hh.fur("cf", b, 20000, 1.0, 0.045, hairmat("cf", "#3a53a6", trans=0.3), jitter=0.9, clump=0.4, seg=3)
    c = M @ np.array([0, 0, z0 + hh + 5.5]); Hh.pompom(c, 4.2, 9.0, hairmat("yp", "#fff6e2", glow=0.08), 2300, 0.56, clump=0.5, jitter=0.45, seg=5, tip=0.8, var=0.15, curl=0.12)
    if SNOW: snow([(o, 0.9)], 3000, 0.66, up=0.20, clump=0.12, thr=0.02); snow([(b, 0.6)], 700, 0.6, up=0.55, clump=0.2, thr=0.1, seed=4); bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=11.2, location=tuple(c)); q = act(); snow([(q, 0.0)], 1100, 0.6, up=0.45, clump=0.2, thr=0.0, seed=8); q.hide_render = True


def party():
    # the New Year hat: a paper cone with wide painted stripes and gold cords, a garland and a ball of gold tinsel
    room(ELEV["party"]); M = rot("Y", 9); nv, nu = 420, 512; z0, r0, hh = 41.5, 27.0, 70.0; t = np.linspace(0, 1, nv)[:, None]; a = np.linspace(0, TAU, nu, endpoint=False)[None, :]; r = r0 * (1 - t) + 0.6; P = np.stack([r * np.sin(a), -r * np.cos(a), np.broadcast_to(z0 + hh * t, (nv, nu)).copy()], 2)
    TURN = 3.3; k = (t ** 0.86 * TURN + a / TAU) % 1; V, F = grid(P @ M.T, cap1=True); o = mesh("cone", V, F, mat("goldpaper", "#ffbf45", 0.34, metal=0.7, coat=0.2)); o.data.materials.append(mat("cream", "#fff3dc", 0.5, coat=0.15)); gold = mat("tinsel", "#ffbf3e", 0.25, metal=0.8, coat=0.2); navy = mat("cord", "#2f4fb0", 0.4, coat=0.3)   # New Year on the navy button: gold and cream, no red (that was a candy cane)
    f_ = (k[:-1] < 0.5).reshape(-1); o.data.polygons.foreach_set("material_index", np.r_[f_.astype(int), np.zeros(nu, int)].astype(np.int32))
    for i in range(2):   # gold cords on both edges of the stripe
        s_ = np.linspace(0.015, 0.96, 420); aa = (0.5 * i - s_ ** 0.86 * TURN) * TAU; rr = r0 * (1 - s_) + 1.0; L = np.stack([rr * np.sin(aa), -rr * np.cos(aa), z0 + hh * s_], 1) @ M.T; tube([tuple(p) for p in L], 1.25, navy, 3)
    d = dict(z0=41.2, r0=28.0, tilt=9, nod=0); V, F = Hh.ring(d, 2.6, 1.0); b = mesh("band", V, F, gold); p_, n_ = surface(b, 2600, seed=6, keep=Hh.front); strands("garland", p_, n_, 5.6, 0.40, gold, seg=4, clump=0.3, jitter=0.75, var=0.3, curl=0.3, tip=0.75)
    c = M @ np.array([0, 0, z0 + hh + 1]); sph(c, 2.6, gold); p_, n_ = surface(act(), 560, seed=5); strands("ball", p_, n_, 8.4, 0.46, gold, seg=5, clump=0.2, jitter=0.5, var=0.3, curl=0.35, tip=0.75)


def semla():
    # Fettisdagen: cream between the button and the lid, icing sugar on top
    bun = mat("bun", "#b9692a", 0.6, sss=0.1, spec=0.35, coat=0.12, bump=(0.35, 0.25, 0.8)); cream = mat("cream", "#fff3dd", 0.55, sss=0.35, spec=0.3); sugar = mat("sugar", "#ffffff", 0.95, sss=0.2)
    n = 13
    for i in range(n * 2):   # piped cream: swirls round the head
        a = TAU * i / (n * 2) * 1.0; c = np.array([33.0 * math.sin(a), -33.0 * math.cos(a), 41.5]); V = []; nu, nv = 48, 26
        for j in range(nv):
            t = j / (nv - 1); rr = 9.6 * (1 - t) ** 0.62 * (0.75 + 0.25 * min(1, t * 6)); z = 13.5 * t
            for k in range(nu): b = TAU * k / nu; q = rr * (1 + 0.16 * math.cos(6 * (b - t * 2.6 - i))); V.append(tuple(c + np.array([q * math.cos(b), q * math.sin(b), z]) + np.array([-math.sin(a), math.cos(a), 0]) * t * 3.0))
        F = [(j * nu + k, j * nu + (k + 1) % nu, (j + 1) * nu + (k + 1) % nu, (j + 1) * nu + k) for j in range(nv - 1) for k in range(nu)]; mesh("swirl", V, F, cream)
    bpy.ops.mesh.primitive_torus_add(major_radius=31, minor_radius=8.5, major_segments=96, minor_segments=24, location=(0, 0, 40)); act().data.materials.append(cream); bpy.ops.object.shade_smooth()
    M = rot("Y", 7) @ rot("X", 3); nv, nu = 60, 120; t = np.linspace(0, 1, nv)[:, None]; a = np.linspace(0, TAU, nu, endpoint=False)[None, :]; ang = t * math.pi / 2; r = 33.5 * np.cos(ang) ** 0.72; z = 53 + 30 * np.sin(ang) ** 0.85; r = r * (1 + 0.015 * np.sin(3 * a + 1) + 0.01 * np.sin(5 * a)); P = np.stack([r * np.sin(a), -r * np.cos(a), np.broadcast_to(z, (nv, nu)).copy()], 2); low = np.stack([31.0 * np.sin(a), -31.0 * np.cos(a), np.full_like(a, 50.0)], 2); P = np.concatenate([low, P], 0); V, F = grid(P @ M.T, cap0=True, cap1=True); lid = mesh("lid", V, F, bun, sub=1)
    p_, n_ = surface(lid, 9000, seed=2); g = np.random.default_rng(3); up = n_[:, 2]; keep = (up > 0.25) & (g.random(len(up)) < np.clip((up - 0.2) * 1.3, 0, 1)) & (vnoise(p_, 0.16, 4)[:, 0] > -0.45); p_, n_ = p_[keep], n_[keep]
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0, location=(0, 0, -500)); s0 = act(); s0.data.materials.append(sugar); me = s0.data; Vv, Ff = [], []; bv = np.array([v.co for v in me.vertices]); bf = np.array([list(f.vertices) for f in me.polygons])
    for i, (p, q) in enumerate(zip(p_, n_)): Vv.append(bv * (0.45 + 0.75 * g.random()) * np.array([1, 1, 0.7]) + p + q * 0.15); Ff.append(bf + i * len(bv))
    mesh("dust", np.concatenate(Vv), np.concatenate(Ff), sugar)


def hearts():
    # two painted wooden hearts on brass springs, on a velvet band
    room(ELEV["hearts"]); m = paint("#d2232f", rough=0.3, coat=0.5); b = brass(); v = mat("velvet", "#a01234", 0.7, sheen=1.0, sheen_tint="#ff7a9a"); u = np.linspace(-46, 46, 60); tube([tuple(np.array([51.6 * math.sin(math.radians(a)), -1, 51.6 * math.cos(math.radians(a))])) for a in u], 3.9 * np.clip(1.25 - (np.abs(u) / 46) ** 10, 0.35, 1), v, 6); [sph((51.6 * math.sin(math.radians(a)), -1, 51.6 * math.cos(math.radians(a))), 2.2, v) for a in (-46, 46)]
    for s in (-1, 1):
        base = np.array([53.0 * math.sin(math.radians(13)) * s, -2, 53.0 * math.cos(math.radians(13))]); d = np.array([s * 0.20, -0.02, 1.0]); d /= np.linalg.norm(d); T = np.linspace(0, 1, 120); n1 = np.cross(d, (0, 1, 0)); n1 /= np.linalg.norm(n1); n2 = np.cross(d, n1); q = T * TAU * 4.5; P = base + np.outer(T * 21, d) + np.outer(3.2 * np.cos(q), n1) + np.outer(3.2 * np.sin(q), n2); tube([tuple(p) for p in P], 0.95, b, 4)
        c = base + d * 31; nu, nv = 120, 40; V = []
        for j in range(nv + 1):   # a fat heart: the flat outline, blown up
            k = math.cos(math.pi * (j / nv - 0.5)) ; y = math.sin(math.pi * (j / nv - 0.5))
            for i in range(nu): a = TAU * i / nu; hx = 16 * math.sin(a) ** 3; hz = 13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a) + 2.5; V.append((hx * k ** 0.8 * 0.86, 6.8 * y, hz * k ** 0.8 * 0.86))
        F = [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv) for i in range(nu)]; R_ = rot("Y", s * 13) @ rot("Z", -s * 12); mesh("heart", (np.array(V) @ R_.T + c), F, m, sub=1)


def easter():
    # a nest of birch twigs with three painted eggs and the coloured feathers of the Swedish "påskris"
    g = np.random.default_rng(8); tw = [mat("twig", c, 0.8) for c in ("#8a5a34", "#a87444", "#6b4528", "#c08f58")]
    for i in range(150):
        a0 = g.random() * TAU; L = 0.9 + g.random() * 1.3; r = 33 + g.normal() * 3.4; z = 43 + g.normal() * 2.6; w = g.normal(size=3) * 2.0; t = np.linspace(0, 1, 18); a = a0 + t * L; rr = r + w[0] * np.sin(t * 5 + w[1]) + 2.5 * (t - 0.5) * g.normal(); zz = z + w[2] * np.sin(t * 4 + w[1]) * 0.8 + (t - 0.5) * g.normal() * 3; tube([(q * math.sin(x), -q * math.cos(x), y) for q, x, y in zip(rr, a, zz)], np.interp(t, (0, 1), (0.95, 0.4)), tw[i % 4], 2)
    def egg(c, h, rt, base, bands):
        nv, nu = 80, 72; t = np.linspace(0, math.pi, nv); V = []; C = []
        for x in t:
            rr = h * 0.37 * math.sin(x) * (1 - 0.13 * math.cos(x)); z = h * 0.5 * math.cos(x)
            for k in range(nu):
                b = TAU * k / nu; V.append((rr * math.cos(b), rr * math.sin(b), z)); col = base; u_ = x / math.pi
                for lo, hi, cc, kind in bands:
                    if lo < u_ < hi and (kind == 0 or (kind == 1 and (k % 12) < 6) or (kind == 2 and abs(u_ - (lo + hi) / 2 - (hi - lo) * 0.28 * math.sin(b * 9)) < (hi - lo) * 0.2)): col = cc
                C.append(srgb(col))
        F = [(j * nu + k, (j + 1) * nu + k, (j + 1) * nu + (k + 1) % nu, j * nu + (k + 1) % nu) for j in range(nv - 1) for k in range(nu)]; R_ = rot("Y", rt[0]) @ rot("X", rt[1]); o = mesh("egg", np.array(V) @ R_.T + np.array(c), F, vmat("shell", 0.4, coat=0.3)); vcol(o, C)
    egg((-15, -18, 55), 29, (-16, -14), "#ffd34d", [(0.30, 0.36, "#d2232f", 0), (0.40, 0.58, "#fff6e4", 0), (0.40, 0.58, "#d2232f", 2), (0.62, 0.68, "#d2232f", 0)]); egg((14, -20, 55), 30, (14, -16), "#2f6fd6", [(0.28, 0.33, "#fff6e4", 0), (0.38, 0.47, "#ffd34d", 1), (0.50, 0.56, "#fff6e4", 0), (0.58, 0.68, "#fff6e4", 2)]); egg((0, -5, 62), 31, (3, -8), "#d2232f", [(0.30, 0.35, "#fff6e4", 0), (0.38, 0.52, "#fff6e4", 2), (0.56, 0.62, "#ffd34d", 0)])
    for (x, y, rt, L, c) in ((-19, 6, -12, 47, "#ff6f9f"), (30, 4, 32, 46, "#1f9d5a"), (22, 8, 17, 51, "#ffb43a"), (-5, 11, -3, 55, "#8f5bd0")):   # feathers
        R_ = rot("Y", rt); base = np.array([x, y, 44.0]); t = np.linspace(0, 1, 30); sp = np.stack([2.5 * np.sin(t * 2.2) * (1 if rt > 0 else -1), -2 * t, t * L], 1) @ R_.T + base; tube([tuple(p) for p in sp], np.interp(t, (0, 1), (0.7, 0.2)), mat("q", "#fff3da", 0.6), 2); P_, N_ = [], []
        n = 2600; u = 0.16 + 0.84 * g.random(n); s_ = np.sign(g.random(n) - 0.5); P_ = np.stack([np.interp(u, t, sp[:, k]) for k in range(3)], 1); d = np.stack([s_ * 1.0, g.normal(size=n) * 0.16, 0.85 + 0.25 * u], 1) @ R_.T; W = 9.5 * np.clip(np.sin(np.pi * np.clip((u - 0.10) / 0.95, 0, 1)) ** 0.7, 0.08, 1); m = hairmat("f", c, trans=0.4, glow=0.05); order = np.arange(n); seg = 5; tt = np.linspace(0, 1, seg); d /= np.linalg.norm(d, axis=1)[:, None]; pts = P_[:, None] + d[:, None] * (W[:, None] * tt)[:, :, None] + np.array([0, 0, 1.0]) * ((W[:, None] * tt ** 2) * 0.25)[:, :, None]
        cu = bpy.data.hair_curves.new("fe"); cu.add_curves([seg] * n); cu.points.foreach_set("position", pts.reshape(-1).astype(np.float32)); cu.points.foreach_set("radius", np.tile(0.2 * (1 - 0.6 * tt), n).astype(np.float32)); o = bpy.data.objects.new("fe", cu); bpy.context.collection.objects.link(o); cu.materials.append(m)


def onring(a, z0, r0): a = math.radians(a); return np.array([r0 * math.sin(a), -r0 * math.cos(a), z0]), np.array([math.sin(a), -math.cos(a), 0.0])   # a = degrees round the head, 0 = to the eye


def lion():
    # the head of the dancing lion (Lunar New Year): painted wood, fur, big eyes, a mirror on the forehead. The button is its mouth
    room(ELEV["lion"]); red = mat("red", "#d2232f", 0.45, coat=0.25); gold = brass("#f7b940", 0.25); w = Hh.white_fur(); cream = paint("#fff1d6"); ink = paint("#1b2340", rough=0.25, coat=0.5)
    nv, nu = 60, 128; t = np.linspace(0, 1, nv)[:, None]; a = np.linspace(0, TAU, nu, endpoint=False)[None, :]; ang = t * math.pi / 2; r = 33.0 * np.cos(ang) ** 0.6 + 0.3; z = 38 + 46 * np.sin(ang) ** 0.9; P = np.stack([r * np.sin(a), -r * np.cos(a), np.broadcast_to(z, (nv, nu)).copy()], 2); V, F = grid(P, cap1=True); mesh("head", V, F, red, sub=1)
    d = dict(z0=39.0, r0=33.0, tilt=0, nod=0); V, F = Hh.ring(d, 5.4, 1.05, lump=Hh.wavy(0.08, 4)); b = mesh("band", V, F, w); Hh.fur("fur", b, 34000, 4.8, 0.16, w, clump=1.25, clump_scale=0.27, jitter=0.3, lean=(0, 0, -0.16))
    for s_ in (-1, 1):
        c = np.array([s_ * 14.0, -28.0, 58.5]); sph(c, 10.2, cream); sph(c + np.array([-s_ * 1.2, -5.4, 0.3]), 6.9, ink); sph(c + np.array([-s_ * 1.2 - 2.4, -11.7, 3.2]), 1.7, cream); sph(c + np.array([-s_ * 1.2 + 2.4, -11.9, -1.8]), 0.8, cream)
        bpy.ops.mesh.primitive_torus_add(major_radius=9.3, minor_radius=1.5, major_segments=64, minor_segments=16, location=tuple(c + np.array([0, 0.5, 0])), rotation=(math.pi / 2, 0, 0)); act().data.materials.append(gold); bpy.ops.object.shade_smooth()
        # eyebrow: a tuft of yellow fur that sweeps up and out
        u = np.linspace(0, 1, 24); L = np.stack([s_ * (3.5 + 19.5 * u), -32.5 + 15 * u ** 2, 69.0 + 6.8 * np.sin(np.pi * (0.10 + 0.86 * u)) - 3.5 * u], 1); o = tube([tuple(q) for q in L], 2.6 * np.sin(np.pi * np.clip(u * 0.9 + 0.08, 0, 1)) ** 0.6, mat("brow", "#ffc23a", 0.9), 4); bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.convert(target="MESH"); o = bpy.context.object; p_, n_ = surface(o, 5200, seed=3); strands("brf", p_, n_, 4.2, 0.17, hairmat("bf", "#ffc63f", glow=0.08), lean=(s_ * 0.05, -0.1, 0.5), clump=0.9, clump_scale=0.3); bpy.ops.object.select_all(action="DESELECT")
        # ear
        e = np.array([s_ * 20.5, -2, 81]); o = sph(e, 9.2, red, sc=(0.66, 0.34, 1.0), rt=(0, s_ * 24, 0)); sph(e + np.array([0, -2.0, 0]), 6.7, paint("#ffb9a8"), sc=(0.58, 0.32, 0.95), rt=(0, s_ * 24, 0)); p_, n_ = surface(o, 4200, seed=2); q = n_[:, 1] > -0.35; strands("ef", p_[q], n_[q], 3.4, 0.15, w, clump=1.0, clump_scale=0.3)
        for k, (x, zz, col) in enumerate(((8.5, 88.0, "#1f9d5a"), (28.0, 70.5, "#2f6fd6"))): Hh.pompom(np.array([s_ * x, -9, zz]), 2.6, 2.6, hairmat("pp%d" % k, col if s_ > 0 else ("#2f6fd6", "#1f9d5a")[k], glow=0.06), 2600, 0.16)
    c = np.array([0, -24.5, 76.5]); bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=5.6, depth=2.4, location=tuple(c), rotation=(math.radians(62), 0, 0)); act().data.materials.append(mat("mirror", "#dcecff", 0.08, metal=0.9)); bpy.ops.mesh.primitive_torus_add(major_radius=6.1, minor_radius=1.4, major_segments=64, minor_segments=16, location=tuple(c + np.array([0, -0.8, 0.5])), rotation=(math.radians(62), 0, 0)); act().data.materials.append(gold); bpy.ops.object.shade_smooth()
    t = np.linspace(0, 1, 30); tube([(0, -6 + 3 * math.sin(x * 2.4), 82 + 27 * x) for x in t], 5.6 * (1 - t) ** 0.8 + 0.8, gold, 6)   # the horn
    Hh.pompom(np.array([0, -4.5, 110.5]), 2.9, 3.0, hairmat("top", "#ff5a4a", glow=0.06), 3000, 0.17)


def cap():
    # the Swedish student cap (Valborg): a white velvet top over a black band, a shiny black peak in front, a gold badge with the cockade
    white = mat("velvet", "#fbfaf6", 0.85, sheen=0.5, spec=0.25, bump=(1.2, 0.06, 0.3)); black = mat("band", "#1b2340", 0.8, sheen=0.4); peak = mat("peak", "#171d35", 0.14, coat=0.9); gold = brass("#f7b940"); room(ELEV["cap"])
    T = rot("X", -5) @ rot("Y", 3); nu = 160
    def turn(prof, m, sub=1, off=(0, 0, 0), sx=1.0, sy=1.0):
        V = []; n = len(prof)
        for r, z in prof:
            for i in range(nu): a = TAU * i / nu; V.append(T @ np.array([r * sx * math.sin(a), -r * sy * math.cos(a), z - 44]) + np.array([0, 0, 44]) + np.array(off))
        F = [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(n - 1) for i in range(nu)]; return mesh("t", V, F, m, sub=sub)
    turn([(28.6, 38.5), (30.0, 39.2), (30.0, 49.0), (29.2, 50.5)], black)
    k = np.linspace(-math.pi / 2, math.pi / 2, 22); turn([(26, 49)] + [(29.5 + 8.0 * math.cos(x) ** 0.8, 56.5 + 7.2 * math.sin(x)) for x in k] + [(21, 65.0), (11, 65.7), (0.02, 65.9)], white, 1, (2, 2, 0))
    bpy.ops.mesh.primitive_torus_add(major_radius=37.2, minor_radius=0.75, major_segments=128, minor_segments=10, location=(2, 2, 56.8)); o = act(); o.data.materials.append(white); bpy.ops.object.shade_smooth(); o.rotation_euler = (math.radians(-5), math.radians(3), 0)
    # the peak: a crescent that comes forward and down
    V = []; nr, na = 12, 60
    for j in range(nr):
        q = j / (nr - 1)
        for i in range(na): a = math.radians(-62 + 124 * i / (na - 1)); w_ = math.cos(a * 1.42) ** 0.7 if abs(a * 1.42) < math.pi / 2 else 0; r = 29.8 + 13.0 * q * w_; V.append((r * math.sin(a), -r * math.cos(a), 41.5 - 4.6 * (q * w_) ** 1.25 + 1.2 * math.sin(q * math.pi) * w_))
    F = [(j * na + i, j * na + i + 1, (j + 1) * na + i + 1, (j + 1) * na + i) for j in range(nr - 1) for i in range(na - 1)]; o = mesh("peak", V, F, peak, sub=1); k_ = o.modifiers.new("t", "SOLIDIFY"); k_.thickness = 1.3
    c = np.array([0, -31.2, 46.6]); sph(c, 4.7, gold, sc=(1, 0.42, 1)); sph(c + np.array([0, -1.5, 0]), 3.4, paint("#2f6fd6", rough=0.25), sc=(1, 0.42, 1)); sph(c + np.array([0, -2.6, 0]), 1.9, paint("#ffd34d", rough=0.25), sc=(1, 0.42, 1))
    for s_ in (-1, 1): L = [onring(s_ * a, 41.9, 30.8)[0] for a in np.linspace(8, 64, 30)]; tube([tuple(q) for q in L], 0.9, gold, 4)


def leafmesh(out, c, n, up, size, m, bend=0.25, twist=0.0):   # a flat leaf (outline) that bends, its back to the head
    n = n / np.linalg.norm(n); u = up - n * up.dot(n); u /= np.linalg.norm(u); s_ = np.cross(u, n); ca, sa = math.cos(twist), math.sin(twist); u, s_ = u * ca + s_ * sa, s_ * ca - u * sa; V = [c + n * 1.2]
    for x, y in out: V.append(c + (s_ * x + u * y) * size + n * (1.2 - bend * (x * x * 1.3 + (y - 0.1) ** 2) * size * 1.0 + 0.6 * abs(x) * size * 0.35))
    F = [(0, 1 + i, 1 + (i + 1) % len(out)) for i in range(len(out))]; o = mesh("leaf", V, F, m); k = o.modifiers.new("t", "SOLIDIFY"); k.thickness = 0.7; return V, u


BIRCH = [(0.42 * math.sin(math.pi * t) ** 0.8 * (1 + 0.10 * math.cos(t * 50)) * (1 - 0.25 * t) * s_, -0.5 + t) for s_, T_ in ((1, np.linspace(0, 1, 16)), (-1, np.linspace(1, 0, 16))) for t in T_]
MAPLE = [(x / 20, -y / 20) for x, y in ((0, -20), (4, -10), (11, -14), (9, -6), (19, -7), (14, 0), (17, 4), (8, 4), (10, 11), (2, 7), (1, 13), (-1, 13), (-2, 7), (-10, 11), (-8, 4), (-17, 4), (-14, 0), (-19, -7), (-9, -6), (-11, -14), (-4, -10))]


def crown():
    # the wreath of Midsummer: birch leaves, daisies, cornflowers, clover, buttercups
    g = np.random.default_rng(12); gr = [mat("lf%d" % i, c, 0.55, sss=0.1, coat=0.1) for i, c in enumerate(("#3f9a3c", "#2f7f35", "#63b548"))]; z0, r0 = 46.5, 30.0
    for i in range(140):   # all round the head: one sees the ones behind it over its top
        a = 360 * i / 140 + g.normal() * 3; p, n = onring(a, z0 + g.normal() * 3.0, r0 + 3.5 + g.random() * 2); n = n + np.array([0, 0, 0.45 + 0.5 * g.normal()]); leafmesh(BIRCH, p, n, np.array([math.cos(math.radians(a)) * (1 if i % 2 else -1), math.sin(math.radians(a)) * (1 if i % 2 else -1), 0.5 * g.normal()]), 11.5 + g.random() * 3, gr[i % 3], 0.02)
    def flower(a, dz, size, kind):
        p, n = onring(a, z0 + dz, r0 + 7.2); n = n + np.array([0, -0.25, 0.42 + dz * 0.05]); n /= np.linalg.norm(n); q = Vector(tuple(n)).to_track_quat("Z", "Y"); R_ = np.array(q.to_matrix()); N_, L_, W_, col, cc, cr = {"daisy": (13, 1.0, 0.19, "#fffdf6", "#ffc62e", 0.36), "corn": (9, 0.95, 0.30, "#3f6ff0", "#24356b", 0.24), "clover": (16, 0.7, 0.16, "#ff7fb2", "#ff9fc6", 0.42), "butter": (5, 0.78, 0.44, "#ffd21c", "#f2a900", 0.24)}[kind]; m = paint(col, rough=0.6, coat=0.05, sss=0.15); mc = paint(cc, rough=0.7, coat=0.0); V, F, k = [], [], 0
        for i in range(N_):
            b = TAU * i / N_ + g.normal() * 0.05; nu, nv = 10, 7
            for y in range(nv + 1):
                for x in range(nu):
                    th, ph = math.pi * y / nv, TAU * x / nu; l = L_ * size * (0.5 - 0.5 * math.cos(th)); w_ = W_ * size * math.sin(th) ** (0.75 if kind != "corn" else 0.5) * math.cos(ph); h = 0.09 * size * math.sin(th) * math.sin(ph) + size * (0.16 if kind != "clover" else 0.55) * (l / size) ** 1.5; V.append((l * math.cos(b) - w_ * math.sin(b), l * math.sin(b) + w_ * math.cos(b), h))
            F += [(k + y * nu + x, k + y * nu + (x + 1) % nu, k + (y + 1) * nu + (x + 1) % nu, k + (y + 1) * nu + x) for y in range(nv) for x in range(nu)]; k += (nv + 1) * nu
        mesh("fl", np.array(V) @ R_.T + p, F, m); sph(p + n * size * (0.10 if kind != "clover" else 0.3), cr * size, mc, sc=(1, 1, 0.62)).rotation_euler = q.to_euler()
    for a, dz, s_, k in ((0, 0.5, 11, "daisy"), (-21, 1.2, 8.6, "corn"), (20, 0.2, 9.2, "butter"), (-41, 0, 10, "clover"), (40, 1.0, 10.4, "daisy"), (-62, 1, 10.2, "daisy"), (60, 0.3, 8.8, "corn"), (-82, 0, 9, "butter"), (80, 0.6, 9.6, "clover"), (-100, 1, 9, "corn"), (99, 1, 9.5, "daisy"), (10, 7.5, 6.4, "clover"), (-10, 7.2, 6.2, "butter"), (-31, 7.5, 6.6, "daisy"), (31, 7.4, 6.2, "corn"), (-52, 7.2, 6, "corn"), (51, 7.4, 6.2, "butter")) + tuple((118 + 20.7 * i, 1.0 + 3.5 * (i % 2), 8.8 + (i % 3) * 0.7, ("daisy", "corn", "butter", "clover")[i % 4]) for i in range(7)): flower(a, dz, s_, k)


def leaves():
    # October: a wreath of maple leaves, rowan berries, two acorns and a chanterelle
    g = np.random.default_rng(21); cols = [mat("m%d" % i, c, 0.6, sss=0.12, coat=0.12) for i, c in enumerate(("#f0722a", "#d23420", "#ffb62e", "#e24a1e", "#f7931f"))]; z0, r0 = 47.0, 29.0; vein = mat("vein", "#7a2a10", 0.7)
    for i in range(29):   # all round the head
        a = -90 + 180 * i / 16 + g.normal() * 2; hi = (i % 2 + (i % 4 == 1)) if 2 < i < 14 else 0; p, n = onring(a, z0 + (hi - 1) * 3.4 + g.normal() * 0.8, r0 + 4.5 + 2.2 * (1 - hi % 2) + g.random() * 2.0); n = n + np.array([0, 0, 0.35 + hi * 0.28 + 0.25 * g.normal()]); sz = (16.0, 19.5, 18.0)[hi] + g.random() * 2.0; tw = g.normal() * 0.45 - math.radians(a) * 0.35; V, u = leafmesh(MAPLE, p, n, np.array([0.25 * g.normal(), 0, 1.0]), sz, cols[i % 5], 0.02, tw); nn = n / np.linalg.norm(n); tube([tuple(V[11] + nn * 0.9), tuple(V[0] + nn * 1.2), tuple(V[1] * 0.85 + V[0] * 0.15 + nn * 0.6)], (0.5, 0.45, 0.15), vein, 2)
        for k in (5, 17): tube([tuple(V[0] + nn * 1.1), tuple(V[k] * 0.8 + V[0] * 0.2 + nn * 0.6)], (0.35, 0.12), vein, 2)
    berry = paint("#d2232f", rough=0.25, coat=0.5); nut, shell = paint("#b8772e", rough=0.35), mat("cupule", "#7a5230", 0.9, bump=(1.2, 0.6, 0.8)); st = mat("st", "#6b4528", 0.8)
    for a0, dz in ((-34, 1.5), (52, 2.5)):
        for k in range(9): p, n = onring(a0 + g.normal() * 5.0, z0 - 1 + dz + g.normal() * 3.2, r0 + 12.5 + g.random() * 2.5); sph(p, 3.0 + 0.4 * g.random(), berry, 24)
    for a, rt in ((14, 22), (25, -14)):
        p, n = onring(a, z0 - 1.0, r0 + 15.0); R_ = (0, rt, 0); o = sph(p + np.array([0, 0, -2.5]), 5.0, nut, sc=(0.86, 0.86, 1.25), rt=R_); d = rot("Y", rt) @ np.array([0, 0, 1.0]); q = p + np.array([0, 0, -2.5]) + d * 3.6; sph(q, 5.1, shell, sc=(1, 1, 0.62), rt=R_); tube([tuple(q + d * 2.5), tuple(q + d * 6.5 + np.array([0.8, 0, 0]))], (0.9, 0.6), st, 3)
    c, n = onring(-9, z0 + 2.5, r0 + 15.0); m = mat("kant", "#f5a81c", 0.6, sss=0.2); nu = 72; V = []; prof = [(2.6, -9), (2.9, -4), (4.2, 1), (7.6, 4.6), (10.4, 6.4), (10.9, 7.4), (9.4, 7.6), (5.5, 5.6), (0.02, 4.2)]
    for r, z in prof:
        for i in range(nu): a = TAU * i / nu; q = r * (1 + (0.10 * math.sin(5 * a + 1) + 0.04 * math.sin(9 * a)) * min(1, max(0, (z + 2) / 8)) + (0.035 * math.cos(a * 24) if z < 6 and r < 10 else 0)); V.append(tuple(c + np.array([q * math.cos(a), q * math.sin(a), z + 1.2 * math.sin(3 * a) * min(1, max(0, (z + 1) / 8))])))
    mesh("kantarell", V, [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(len(prof) - 1) for i in range(nu)], m, sub=1)


if __name__ == "__main__":
    out, px, smp = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for n in sys.argv[4:]:
        t = time.time(); reset(smp); light(); camera(BOXES[n], px, ELEV[n]); ball(50.3); globals()[n](); render(out + "/" + n + ".png"); print("done", n, round(time.time() - t, 1), flush=True)
