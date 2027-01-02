# The other hats of the winter, real 3D in button units (see kit.py, hats.py): star, goat, beanie, party, semla, hearts, easter.
# python winter.py <out dir> <px per unit> <samples> name ...        box of each picture: BOXES
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import hats as Hh

BOXES = {"star": [-62, -128, 124, 112], "goat": [-62, -122, 124, 108], "beanie": [-62, -112, 124, 98], "party": [-62, -134, 124, 118], "semla": [-62, -114, 124, 100], "hearts": [-62, -112, 124, 98], "easter": [-62, -106, 124, 92]}
ELEV = {"star": 8, "goat": 8, "beanie": 8, "party": 8, "semla": 12, "hearts": 8, "easter": 14}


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
    room(ELEV["star"]); c = np.array([0, -4, 90.0]); gold = mat("goldpaper", "#f6b83c", 0.34, metal=0.85); red = mat("redpaper", "#c8202c", 0.5, coat=0.2); white = mat("wpaper", "#fff3da", 0.6)
    def points(n, R, r, d, rot_, m, y=0.0, back=-3.0):
        V, F = [tuple(c + np.array([0, y - d, 0])), tuple(c + np.array([0, y - back, 0]))], []
        for i in range(2 * n): a = math.radians(rot_ + i * 180 / n); q = R if i % 2 == 0 else r; V.append(tuple(c + np.array([q * math.sin(a), y, q * math.cos(a)])))
        for i in range(2 * n): F += [(0, 2 + i, 2 + (i + 1) % (2 * n)), (1, 2 + (i + 1) % (2 * n), 2 + i)]
        return facet(V, F, m)
    points(8, 25.5, 12.5, 7, 22.5, red, 2.5); points(4, 24, 13, 9, 45, gold, 1.0); points(4, 33.5, 11, 11, 0, gold, -1.0)
    bpy.ops.mesh.primitive_torus_add(major_radius=8.6, minor_radius=1.7, major_segments=64, minor_segments=16, location=tuple(c + np.array([0, -9.5, 0])), rotation=(math.pi / 2, 0, 0)); act().data.materials.append(red); bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=8.4, depth=3, location=tuple(c + np.array([0, -8.5, 0])), rotation=(math.pi / 2, 0, 0)); act().data.materials.append(mat("green", "#14613f", 0.45, coat=0.2)); c2 = c.copy(); c = c + np.array([0, -10.2, 0]); points(8, 7.0, 3.2, 2.2, 0, white); c = c2
    for i in range(4): a = math.radians(90 * i); sph(c + np.array([33.5 * math.sin(a), -1, 33.5 * math.cos(a)]), 2.7, white)
    wood = mat("stick", "#8a5527", 0.6, coat=0.1); tube([(0, -2, 46), (0, -3, 64)], 2.3, wood)
    # the gold cap of the ball, ribbons to both sides
    b = brass(); n = 72; V, F = [], []
    for j, (r, z) in enumerate(((16.5, 44.6), (16.8, 46.5), (15.2, 52.5), (13.4, 55.2), (8, 56.6), (0.01, 57))):
        for i in range(n): a = TAU * i / n; q = r * (1 + (0.035 * math.cos(a * 18) if j < 4 else 0)); V.append((q * math.sin(a), -q * math.cos(a), z))
    F = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(5) for i in range(n)]; mesh("cap", V, F, b)
    for s, col in ((-1, "#c8202c"), (1, "#1f8a4f")):
        m = mat("silk", col, 0.32, sheen=0.6, coat=0.3); V, F = [], []; N_ = 40
        for i in range(N_):
            t = i / (N_ - 1); a = 12 + 36 * t; p = head(s * (26 + 54 * t), 62 - 24 * t, 53.0 + 2.2 * math.sin(t * 7.5) * (1 - t * 0.4)); q = head(s * (26 + 54 * t), 62 - 24 * t - 8.5, 52.2 + 2.2 * math.sin(t * 7.5 + 0.5) * (1 - t * 0.4)); V += [tuple(p), tuple((p + q) / 2 + np.array([0, -0.5, 0])), tuple(q)]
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
    # a knitted winter hat: navy and cream, a row of stars, a ribbed cuff, a ball of yarn
    M = rot("Y", 7); nv, nu = 150, 264; N = 33; R = 20; z0, r0, hh = 38.0, 34.5, 47.0; t = np.linspace(0, 1, nv)[:, None]; a = np.linspace(0, TAU, nu, endpoint=False)[None, :]
    ang = t * math.pi / 2; r = r0 * 1.05 * np.cos(ang) ** 0.62 + 0.5; z = z0 + hh * np.sin(ang) ** 0.92; P = np.stack([r * np.sin(a), -r * np.cos(a), np.broadcast_to(z, (nv, nu)).copy()], 2); n = Hh.normals(P); n = np.where((n[:, :, :1] * P[:, :, :1] + n[:, :, 1:2] * P[:, :, 1:2]).mean() < 0, -n, n)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, 0], axis=0), axis=1))]; v = s / s[-1] * R; u = np.arange(nu) / nu * N; x = (u % 1) - 0.5; ax = np.abs(x); y = (v[:, None] + ax[None, :] * 1.15) % 1; leg = np.clip(1 - ((ax - 0.25) / 0.25) ** 2, 0, 1)[None, :]; h = leg ** 0.6 * np.clip(1 - (2 * y - 1) ** 2, 0, 1) ** 0.5
    row = np.floor(v[:, None] + ax[None, :] * 1.15).astype(int); col = np.broadcast_to(np.floor(u).astype(int), (nv, nu)) % 11; CH = ["...........", ".....#.....", "..#..#..#..", "...#.#.#...", "....###....", ".#########.", "....###....", "...#.#.#...", "..#..#..#..", ".....#.....", "..........."]   # a star of 11 x 11 stitches
    pat = np.zeros((nv, nu), bool)
    for q in range(11): pat |= (row == q + 2) & np.array([c == "#" for c in CH[q]])[col]
    pat |= ((row == 0) | (row == 14)) & (np.broadcast_to(np.floor(u).astype(int), (nv, nu)) % 2 == 0); pat |= (row == 16)
    Q = P + n * ((h - 0.35) * 1.7 * np.clip((1 - t) * 7, 0.15, 1))[:, :, None]; Q[:, :, 0] += 0; V, F = grid(Q @ M.T, cap1=True); navy, cream = np.array(srgb("#2a3f86")), np.array(srgb("#fff2d6")); C = np.where(pat[:, :, None], cream, navy).reshape(-1, 4); C = np.vstack([C, navy]); o = mesh("dome", V, F, vmat("yarn", 0.95, sheen=0.45, bump=(2.2, 0.35, 0.5), spec=0.2)); vcol(o, C)
    d = dict(z0=38.6, r0=33.2, tilt=7, nod=0); w = mat("cuff", "#2f4794", 0.95, sheen=0.45, bump=(2.2, 0.35, 0.5), spec=0.2); V, F = Hh.ring(d, 7.0, 1.42, 900, 36, lump=lambda a_, v_: 0.20 * (abs(np.cos(a_ * 18)) ** 0.75 - 0.5), out=-0.5); b = mesh("cuff", V, F, w); Hh.fur("cf", b, 20000, 1.0, 0.045, hairmat("cf", "#3a53a6", trans=0.3), jitter=0.9, clump=0.4, seg=3)
    c = M @ np.array([0, 0, z0 + hh + 5.5]); Hh.pompom(c, 4.2, 9.0, hairmat("yp", "#fff6e2", glow=0.08), 2300, 0.56, clump=0.5, jitter=0.45, seg=5, tip=0.8, var=0.15, curl=0.12)


def party():
    # the New Year hat: a paper cone with painted stripes, a ball of gold tinsel, a soft edge
    room(ELEV["party"]); M = rot("Y", 9); nv, nu = 90, 128; z0, r0, hh = 40.5, 27.5, 74.0; t = np.linspace(0, 1, nv)[:, None]; a = np.linspace(0, TAU, nu, endpoint=False)[None, :]; r = r0 * (1 - t) + 0.6; P = np.stack([r * np.sin(a), -r * np.cos(a), np.broadcast_to(z0 + hh * t, (nv, nu)).copy()], 2)
    cols = [srgb(c) for c in ("#24356b", "#fff1d0", "#c8202c", "#fff1d0")]; k = (t * 5.2 + a / TAU * 2.0) % 1; C = np.zeros((nv, nu, 4)); q = (k * 4).astype(int) % 4
    V, F = grid(P @ M.T, cap1=True); m = vmat("paper", 0.42, coat=0.35); o = mesh("cone", V, F, m); fine = None
    for i, c in enumerate(cols): C[q == i] = c
    vcol(o, np.vstack([C.reshape(-1, 4), srgb("#f2b136")])); gold = brass("#f6bd45", 0.24)
    for i in range(2):   # two gold cords that run with the stripes
        s_ = np.linspace(0.02, 0.97, 220); aa = (-(s_ * 5.2) + 0.5 * i) * TAU / 2.0; rr = r0 * (1 - s_) + 0.9; L = np.stack([rr * np.sin(aa), -rr * np.cos(aa), z0 + hh * s_], 1) @ M.T; tube([tuple(p) for p in L], 0.75, gold, 3)
    w = Hh.white_fur(); d = dict(z0=40.2, r0=28.2, tilt=9, nod=0); V, F = Hh.ring(d, 4.2, 1.0, lump=Hh.wavy(0.08, 4)); b = mesh("band", V, F, w); Hh.fur("fur", b, 30000, 4.0, 0.15, w, clump=1.2, clump_scale=0.34, jitter=0.35)
    c = M @ np.array([0, 0, z0 + hh + 2]); P_, N_ = [], []; bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=2.5, location=tuple(c)); s0 = act(); s0.data.materials.append(gold); p_, n_ = surface(s0, 420, seed=5); strands("tinsel", p_, n_, 9.0, 0.42, gold, seg=5, clump=0.2, jitter=0.5, var=0.3, curl=0.35, tip=0.7)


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
    room(ELEV["hearts"]); m = paint("#d2232f", rough=0.3, coat=0.5); b = brass(); v = mat("velvet", "#a01234", 0.7, sheen=1.0, sheen_tint="#ff7a9a"); u = np.linspace(-58, 58, 60); tube([tuple(np.array([52.0 * math.sin(math.radians(a)), 0, 52.0 * math.cos(math.radians(a))])) for a in u], 4.2, v, 5)
    for s in (-1, 1):
        base = np.array([52.5 * math.sin(math.radians(20)) * s, -1, 52.5 * math.cos(math.radians(20))]); d = np.array([s * 0.30, -0.02, 1.0]); d /= np.linalg.norm(d); T = np.linspace(0, 1, 120); n1 = np.cross(d, (0, 1, 0)); n1 /= np.linalg.norm(n1); n2 = np.cross(d, n1); q = T * TAU * 4.5; P = base + np.outer(T * 21, d) + np.outer(3.2 * np.cos(q), n1) + np.outer(3.2 * np.sin(q), n2); tube([tuple(p) for p in P], 0.95, b, 4)
        c = base + d * 33; nu, nv = 120, 40; V = []
        for j in range(nv + 1):   # a fat heart: the flat outline, blown up
            k = math.cos(math.pi * (j / nv - 0.5)) ; y = math.sin(math.pi * (j / nv - 0.5))
            for i in range(nu): a = TAU * i / nu; hx = 16 * math.sin(a) ** 3; hz = 13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a) + 2.5; V.append((hx * k ** 0.8 * 0.98, 7.2 * y, hz * k ** 0.8 * 0.98))
        F = [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv) for i in range(nu)]; R_ = rot("Y", s * 13) @ rot("Z", -s * 12); mesh("heart", (np.array(V) @ R_.T + c), F, m, sub=1)


def easter():
    # a nest of birch twigs with three painted eggs and the coloured feathers of the Swedish "påskris"
    g = np.random.default_rng(8); tw = [mat("twig", c, 0.8) for c in ("#6b4528", "#8a5c36", "#4d3120", "#a07448")]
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
    for (x, y, rt, L, c) in ((-27, 3, -32, 46, "#ff6f9f"), (27, 4, 30, 48, "#1f9d5a"), (21, 9, 14, 52, "#ffb43a"), (-19, 9, -14, 50, "#8f5bd0")):   # feathers
        R_ = rot("Y", rt); base = np.array([x, y, 44.0]); t = np.linspace(0, 1, 30); sp = np.stack([2.5 * np.sin(t * 2.2) * (1 if rt > 0 else -1), -2 * t, t * L], 1) @ R_.T + base; tube([tuple(p) for p in sp], np.interp(t, (0, 1), (0.7, 0.2)), mat("q", "#fff3da", 0.6), 2); P_, N_ = [], []
        n = 2600; u = 0.16 + 0.84 * g.random(n); s_ = np.sign(g.random(n) - 0.5); P_ = np.stack([np.interp(u, t, sp[:, k]) for k in range(3)], 1); d = np.stack([s_ * 1.0, g.normal(size=n) * 0.16, 0.85 + 0.25 * u], 1) @ R_.T; W = 9.5 * np.clip(np.sin(np.pi * np.clip((u - 0.10) / 0.95, 0, 1)) ** 0.7, 0.08, 1); m = hairmat("f", c, trans=0.4, glow=0.05); order = np.arange(n); seg = 5; tt = np.linspace(0, 1, seg); d /= np.linalg.norm(d, axis=1)[:, None]; pts = P_[:, None] + d[:, None] * (W[:, None] * tt)[:, :, None] + np.array([0, 0, 1.0]) * ((W[:, None] * tt ** 2) * 0.25)[:, :, None]
        cu = bpy.data.hair_curves.new("fe"); cu.add_curves([seg] * n); cu.points.foreach_set("position", pts.reshape(-1).astype(np.float32)); cu.points.foreach_set("radius", np.tile(0.2 * (1 - 0.6 * tt), n).astype(np.float32)); o = bpy.data.objects.new("fe", cu); bpy.context.collection.objects.link(o); cu.materials.append(m)


if __name__ == "__main__":
    out, px, smp = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for n in sys.argv[4:]:
        t = time.time(); reset(smp); light(); camera(BOXES[n], px, ELEV[n]); ball(50.3); globals()[n](); render(out + "/" + n + ".png"); print("done", n, round(time.time() - t, 1), flush=True)
