# Step 2 (Blender): a hat from its cloth (shapes.py) → a picture with a transparent ground.
# python hats.py <dir with .npz> <out dir> <px per unit> <samples> name ...
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

BOX = [-60, -108, 145, 130]   # the ten of round 0 were made with [-75, -150, 175, 215]


def soft_world(metal=False):
    # soft boxes that only mirrors see (foil, gold, satin): upper left big and warm, right small and cool
    for loc, size, col, e in (((-260, -260, 300), (300, 220), (1, 0.96, 0.9), 9), ((320, -160, 120), (70, 300), (0.75, 0.82, 1), 5), ((40, -420, -160), (420, 60), (0.55, 0.45, 0.9), 1.6), ((60, 260, 380), (400, 120), (1, 1, 1), 5)):
        bpy.ops.mesh.primitive_plane_add(size=1, location=loc); o = bpy.context.object; o.scale = (size[0], size[1], 1); o.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        o.rotation_euler = Vector(loc).to_track_quat("Z", "Y").to_euler(); m = mat("box", "#000000", emission=("#ffffff", e)); m.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (*col, 1)
        o.data.materials.append(m); o.visible_camera = False; o.visible_diffuse = False; o.visible_shadow = False


def ring(d, minor, squash=1.0, nu=160, nv=28, lump=None, out=0.0):
    # a band round the head: a torus on the ball, turned with the hat. squash > 1 = higher than thick
    z0, r0 = float(d["z0"]), float(d["r0"]) + out; M = rot("Y", float(d["tilt"])) @ rot("X", -float(d["nod"]))
    u = np.linspace(0, TAU, nu, endpoint=False); v = np.linspace(0, TAU, nv, endpoint=False); P = np.zeros((nu, nv, 3))
    for i, a in enumerate(u):
        k = minor * (1 + (lump(a, v) if lump else 0)); x = r0 + k * np.cos(v); P[i] = np.stack([x * np.cos(a), x * np.sin(a), z0 + k * squash * np.sin(v) + (r0 - 33) * 0], 1)
    V = P.reshape(-1, 3) @ M.T; F = [(i * nv + j, ((i + 1) % nu) * nv + j, ((i + 1) % nu) * nv + (j + 1) % nv, i * nv + (j + 1) % nv) for i in range(nu) for j in range(nv)]
    return V, F


def front(P, N): return (P[:, 1] < 12)   # no hair behind the head


def fur(name, o, n, L, r, m, **kw):
    P, N = surface(o, n, seed=kw.pop("sd", 1), keep=front); return strands(name, P, N, L, r, m, **kw)


def pompom(c, r, L, m, n=9000, rad=0.17, **kw):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, radius=r, location=tuple(c)); o = bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(m)
    P, N = surface(o, n, seed=5); strands("pom", P, N, L, rad, m, **dict(dict(clump=1.1, clump_scale=0.33, jitter=0.5, lean=(0.02, -0.02, -0.10), seed=9), **kw)); return o


def finer(P, ku=4, kv=3):
    # more points between the cloth points (smooth in both ways), for stitches
    nv, nu, _ = P.shape; out = np.zeros((nv, nu * ku, 3)); w = np.concatenate([P, P[:, :3]], 1)
    for k in range(ku):
        t = k / ku; a, b, c, d = np.roll(P, 1, 1), P, np.roll(P, -1, 1), np.roll(P, -2, 1)
        out[:, k::ku] = 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3)
    i = np.linspace(0, nv - 1, (nv - 1) * kv + 1); j = np.minimum(i.astype(int), nv - 2); f = (i - j)[:, None, None]
    q = np.concatenate([out[:1] * 2 - out[1:2], out, out[-1:] * 2 - out[-2:-1]], 0); a, b, c, d = q[j], q[j + 1], q[j + 2], q[j + 3]
    return 0.5 * ((2 * b) + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f ** 3)


def normals(P):
    n = np.cross(np.roll(P, -1, 1) - np.roll(P, 1, 1), np.gradient(P, axis=0)); return n / (np.linalg.norm(n, axis=2)[:, :, None] + 1e-9)


def cloth_obj(P, m, sub=2, thick=0.0):
    V, F = grid(P, cap1=True); o = mesh("hat", V, F, m, sub=sub)
    return o


def fuzz(o, m, n=26000, L=0.9, r=0.06): return fur("fuzz", o, n, L, r, m, clump=0.5, jitter=0.9, seg=3, sd=3)


RED, WHITE = "#c9101c", "#ffffff"
def red_felt(sheen=0.45): return mat("felt", RED, 0.9, sheen=sheen, sheen_tint="#ff7a68", bump=(1.4, 0.22, 0.4))
def white_fur(): return hairmat("white", WHITE, glow=0.10)


def s1(d, P):   # the classic: felt, long fur, the tip hangs free at the right
    o = cloth_obj(P, red_felt()); fuzz(o, hairmat("rf", "#d61a26", trans=0.2)); w = white_fur()
    V, F = ring(d, 6.2, 1.05); b = mesh("band", V, F, w); fur("fur", b, 34000, 4.6, 0.17, w, clump=1.1, clump_scale=0.30, lean=(0, 0, -0.18))
    pompom(P[-1].mean(0) + np.array([0.5, -1, -5]), 6.2, 4.6, w, 11000)

def s2(d, P):   # big and plush: a short thick hat, a very thick band, a big pompom
    o = cloth_obj(P, red_felt(0.7)); fuzz(o, hairmat("rf", "#dd2430", trans=0.3), 40000, 1.7, 0.08); w = white_fur()
    V, F = ring(d, 8.6, 0.95, out=-0.5); b = mesh("band", V, F, w); fur("fur", b, 42000, 4.2, 0.17, w, clump=1.5, clump_scale=0.24, jitter=0.25)
    pompom(P[-1].mean(0) + np.array([4, -3, -4]), 9.5, 4.2, w, 16000, clump=1.5, clump_scale=0.24, jitter=0.25)

def s3(d, P):   # small, on one side of the head
    o = cloth_obj(P, red_felt()); fuzz(o, hairmat("rf", "#d61a26", trans=0.2), 18000); w = white_fur()
    V, F = ring(d, 5.0, 1.05); b = mesh("band", V, F, w); fur("fur", b, 24000, 3.8, 0.17, w, clump=1.1, clump_scale=0.36, lean=(0, 0, -0.1))
    pompom(P[-1].mean(0) + np.array([0.5, -1, -3]), 5.4, 3.9, w, 9000)

def s4(d, P):   # the hat of a Swedish tomte: thick wool felt, tall, a rolled hem, no fur, no pompom
    m = mat("wool", "#a50f18", 1.0, sheen=0.6, sheen_tint="#ff8a70", bump=(0.55, 0.9, 1.0)); o = cloth_obj(P, m); fuzz(o, hairmat("rf", "#b51822", trans=0.15), 46000, 1.5, 0.07)
    g = mat("hem", "#d8cfc0", 1.0, sheen=0.5, bump=(0.5, 1.0, 1.1)); rn = np.random.default_rng(4); ph = rn.random(6) * TAU
    V, F = ring(d, 5.2, 1.35, lump=lambda a, v: 0.10 * np.sin(3 * a + ph[0]) + 0.06 * np.sin(7 * a + ph[1] + np.sin(v)) + 0.10 * np.cos(v * 2 + 0.4 * np.sin(4 * a))); b = mesh("hem", V, F, g); fur("hf", b, 24000, 1.4, 0.07, hairmat("gf", "#e8e0d2", trans=0.2), clump=0.6, jitter=0.9, seg=3)

def knit(P, N=34, M=24, amp=1.15):   # V stitches: columns N, rows M
    q = finer(P, 6, 5); nv, nu, _ = q.shape; n = normals(q); u = np.arange(nu) / nu * N; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q.mean(1), axis=0), axis=1))]; s = s / s[-1]; v = (s ** 0.92) * M
    x = (u % 1) - 0.5; ax = np.abs(x); y = (v[:, None] + ax[None, :] * 1.15) % 1; leg = np.clip(1 - ((ax - 0.25) / 0.25) ** 2, 0, 1)[None, :]; h = leg ** 0.6 * np.clip(1 - (2 * y - 1) ** 2, 0, 1) ** 0.5
    fade = np.clip((1 - s) * 6, 0, 1)[:, None]; return q + n * ((h - 0.35) * amp * fade)[:, :, None]

def s5(d, P):   # knitted: V stitches, a ribbed cuff, a pompom of yarn
    m = mat("yarn", "#c4121e", 0.95, sheen=0.5, sheen_tint="#ff7a68", bump=(2.4, 0.5, 0.5)); o = cloth_obj(knit(P), m, 0); fuzz(o, hairmat("rf", "#d8303a", trans=0.3), 22000, 1.2, 0.05)
    w = mat("cuff", "#f4eee2", 0.95, sheen=0.4, bump=(2.4, 0.5, 0.5)); V, F = ring(d, 6.6, 1.45, 900, 30, lump=lambda a, v: 0.17 * (abs(np.cos(a * 30)) ** 0.7 - 0.5), out=-0.5); b = mesh("cuff", V, F, w); fur("cf", b, 20000, 1.1, 0.05, hairmat("cf", "#ffffff", glow=0.08), jitter=0.9, clump=0.4, seg=3)
    c = P[-1].mean(0) + np.array([3, -3, -3]); pompom(c, 3.5, 8.2, hairmat("yp", "#fbf6ea", glow=0.06), 1700, 0.52, clump=0.5, jitter=0.45, seg=5, tip=0.8, var=0.15, curl=0.12)

def s6(d, P):   # a foil balloon, like the golden 2027 on the map
    soft_world(); q = finer(P, 4, 3); nv, nu, _ = q.shape; n = normals(q); v = np.linspace(0, 1, nv)[:, None]; a = np.arange(nu) / nu * TAU
    w = 0.35 * np.sin(a * 23 + 3 * np.sin(v * 9)) * np.exp(-((v - 0.02) / 0.05) ** 2) + 0.5 * np.sin(a * 17 + 2) * np.exp(-((1 - v) / 0.10) ** 2); q = q + n * w[:, :, None]
    cloth_obj(q, mat("foil", "#d40f22", 0.20, metal=0.92, coat=0.6), 1); m = mat("pearl", "#f3f0ff", 0.24, metal=0.55, coat=0.6)
    V, F = ring(d, 8.0, 1.0, 480, 40, lump=lambda a, v: 0.05 * np.sin(a * 46) * np.abs(np.cos(v)) ** 6 + 0.03 * np.sin(a * 9)); mesh("band", V, F, m)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=10, location=tuple(P[-1].mean(0) + np.array([5, -2, 3]))); bpy.ops.object.shade_smooth(); bpy.context.object.data.materials.append(m)

def s7(d, P):   # clay: simple smooth shapes, the fur is a row of soft balls
    soft_world(); cloth_obj(P, mat("clay", "#dc1a2a", 0.42, sss=0.25, coat=0.15), 2); m = mat("wclay", "#fbfaff", 0.5, sss=0.5); M = rot("Y", float(d["tilt"]))
    rn = np.random.default_rng(6); z0, r0 = float(d["z0"]), float(d["r0"])
    for i in range(17):
        a = i / 17 * TAU + 0.1; r = 7.4 + rn.random() * 1.1; p = M @ np.array([(r0 + 0.5) * math.cos(a), (r0 + 0.5) * math.sin(a), z0 + (rn.random() - 0.5) * 1.6]); bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, radius=r, location=tuple(p)); bpy.ops.object.shade_smooth(); bpy.context.object.data.materials.append(m)
    c = P[-1].mean(0) + np.array([4, -2, -3]); bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=9.6, location=tuple(c)); bpy.ops.object.shade_smooth(); bpy.context.object.data.materials.append(m)

def s8(d, P):   # the tip falls to the front, seen more from above
    o = cloth_obj(P, red_felt()); fuzz(o, hairmat("rf", "#d61a26", trans=0.2)); w = white_fur()
    V, F = ring(d, 5.6, 1.05); b = mesh("band", V, F, w); fur("fur", b, 34000, 4.2, 0.17, w, clump=1.1, clump_scale=0.30, lean=(0, 0, -0.12))
    pompom(P[-1].mean(0) + np.array([0, -2, 0]), 6.0, 4.2, w, 11000)

def s9(d, P):   # a long night cap: the tail hangs beside the button
    m = mat("jersey", "#c41420", 0.95, sheen=0.5, sheen_tint="#ff7a68", bump=(1.4, 0.3, 0.4)); q = finer(P, 2, 2); o = cloth_obj(q, m, 1); fuzz(o, hairmat("rf", "#d61a26", trans=0.2)); w = white_fur()
    V, F = ring(d, 5.8, 1.1); b = mesh("band", V, F, w); fur("fur", b, 32000, 4.2, 0.17, w, clump=1.1, clump_scale=0.30, lean=(0, 0, -0.15))
    pompom(P[-1].mean(0) + np.array([0, 0, -5]), 6.4, 4.4, w, 11000)

def s10(d, P):   # velvet, a golden bell, holly on the band
    soft_world(); m = mat("velvet", "#9c0a1a", 0.55, sheen=1.0, sheen_tint="#ff5a6a", spec=0.3); cloth_obj(P, m, 2); w = white_fur()
    V, F = ring(d, 6.0, 1.05); b = mesh("band", V, F, w); fur("fur", b, 34000, 3.6, 0.16, w, clump=1.2, clump_scale=0.34, lean=(0, 0, -0.15))
    g = mat("gold", "#ffc23a", 0.2, metal=1.0, coat=0.3); c = P[-1].mean(0) + np.array([0, -2, -7]); bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=7.6, location=tuple(c)); bpy.ops.object.shade_smooth(); bell = bpy.context.object; bell.data.materials.append(g)
    bpy.ops.mesh.primitive_torus_add(major_radius=7.6, minor_radius=0.9, major_segments=64, minor_segments=12, location=tuple(c)); bpy.context.object.data.materials.append(g); bpy.ops.object.shade_smooth()
    k = mat("slot", "#2a1400", 0.6); bpy.ops.mesh.primitive_cube_add(size=1, location=tuple(c + np.array([0, -7.0, -4.0])), scale=(1.5, 3, 5.5)); bpy.context.object.data.materials.append(k)
    M = rot("Y", float(d["tilt"])); lf = mat("leaf", "#1f7a3a", 0.35, coat=0.5); be = mat("berry", "#e0101c", 0.2, coat=0.8)
    for s_ in (-1, 1):
        t = np.linspace(0, 1, 15); wd = 3.6 * np.sin(np.pi * t) ** 0.7 * (1 + 0.28 * np.cos(t * TAU * 3.5)); L = 15; pts = [(x * L, 0, 0) for x in t]; V = []; 
        for i, x in enumerate(t): V += [(x * L, -1.2 * math.sin(math.pi * x), wd[i]), (x * L, -2.0 * math.sin(math.pi * x), 0), (x * L, -1.2 * math.sin(math.pi * x), -wd[i])]
        F = [(3 * i + j, 3 * i + 3 + j, 3 * i + 4 + j, 3 * i + 1 + j) for i in range(14) for j in range(2)]; c0 = M @ np.array([-13, -float(d["r0"]) - 4.5, float(d["z0"]) + 3]); R_ = rot("Y", -14 if s_ > 0 else -152); V = [R_ @ np.array(v) + c0 for v in V]; mesh("leaf", V, F, lf, sub=1)
    for dx, dz in ((-1.8, 1.6), (2.0, 1.2), (0.2, -1.8)): bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=2.3, location=tuple(M @ np.array([-13 + dx, -float(d["r0"]) - 7.5, float(d["z0"]) + 3 + dz]))); bpy.ops.object.shade_smooth(); bpy.context.object.data.materials.append(be)


# ---------- the best three ----------
def wavy(amp=0.07, seed=1):   # a band of fur is never perfectly even
    g = np.random.default_rng(seed); p = g.random(5) * TAU; return lambda a, v: amp * (0.6 * np.sin(5 * a + p[0]) + 0.5 * np.sin(9 * a + p[1]) + 0.35 * np.sin(14 * a + p[2]))
def red_soft(c="#cf1a27"): return mat("felt", c, 0.92, sheen=0.55, sheen_tint="#ff8a78", bump=(0.9, 0.10, 0.35), spec=0.25)
def down(o, c="#cf1a27", n=30000, L=1.3): fuzz(o, hairmat("rf", c, trans=0.25), n, L, 0.045)   # the same red as the felt: a soft edge, no grain

def A1(d, P):
    o = cloth_obj(finer(P, 2, 2), red_soft(), 1); down(o); w = white_fur()
    V, F = ring(d, 6.4, 1.08, lump=wavy(0.08, 2)); b = mesh("band", V, F, w); fur("fur", b, 40000, 4.8, 0.16, w, clump=1.25, clump_scale=0.27, jitter=0.28, lean=(0, 0, -0.16))
    pompom(P[-1].mean(0) + np.array([0.6, -1, -3.5]), 6.6, 4.8, w, 13000)
def B1(d, P):
    o = cloth_obj(finer(P, 2, 2), red_soft(), 1); down(o, n=22000); w = white_fur()
    V, F = ring(d, 5.4, 1.08, lump=wavy(0.08, 3)); b = mesh("band", V, F, w); fur("fur", b, 32000, 4.2, 0.16, w, clump=1.25, clump_scale=0.30, jitter=0.28, lean=(0, 0, -0.12))
    pompom(P[-1].mean(0) + np.array([0.6, -1, -3]), 5.8, 4.3, w, 11000)
def C1(d, P, N=26, M=15, amp=1.9, ribs=17):
    m = mat("yarn", "#cb1826", 0.95, sheen=0.5, sheen_tint="#ff8a78", bump=(2.2, 0.35, 0.5), spec=0.2); o = cloth_obj(knit(P, N, M, amp), m, 0); fuzz(o, hairmat("rf", "#d8303a", trans=0.3), 26000, 1.3, 0.045)
    w = mat("cuff", "#fbf5ea", 0.95, sheen=0.4, bump=(2.2, 0.35, 0.5), spec=0.2); V, F = ring(d, 7.2, 1.42, 900, 36, lump=lambda a, v: 0.20 * (abs(np.cos(a * ribs)) ** 0.75 - 0.5), out=-0.5); b = mesh("cuff", V, F, w); fur("cf", b, 24000, 1.1, 0.045, hairmat("cf", "#ffffff", glow=0.08), jitter=0.9, clump=0.4, seg=3)
    c = P[-1].mean(0) + np.array([2, -2, -3.5]); pompom(c, 3.5, 8.8, hairmat("yp", "#fffaf0", glow=0.08), 1900, 0.56, clump=0.5, jitter=0.45, seg=5, tip=0.8, var=0.15, curl=0.12)

def A2(d, P): A1(d, P)
def tip(P, at=44, end=0.42):   # the last rings become a soft cone: no pinch and no line over the ball
    Q = P.copy(); c = P.mean(1); n = len(P); S = P[at] - c[at]
    for i in range(at, n):
        t = (i - at) / (n - 1 - at); w = min(1, (i - at) / 6); w = w * w * (3 - 2 * w); Q[i] = c[i] + (P[i] - c[i]) * (1 - w) + S * (1 - (1 - end) * t) * w
    return Q
def one(d, P, fine=None):   # the final Santa hat: one smooth cloth; the fur is combed a little to the side and down, so nowhere it points straight at the eye (a bare white spot)
    P = tip(P); o = cloth_obj(finer(P, 2, 2), mat("felt", "#d2232f", 0.92, sheen=0.55, sheen_tint="#ff8a78", bump=(0.8, 0.05, 0.3), spec=0.22, sss=0.04), 1); w = white_fur()
    V, F = ring(d, 6.5, 1.06, lump=wavy(0.045, 5)); b = mesh("band", V, F, w); fur("fur", b, 52000, 4.5, 0.15, w, clump=0.95, clump_scale=0.46, jitter=0.42, lean=(0.34, 0, -0.42), curl=0.12)
    c = P[-2].mean(0) + np.array([0.4, -1.2, -2.0]); pompom(c, 6.9, 4.6, w, 17000, 0.155, lean=(0.16, 0, -0.22), clump=0.95, clump_scale=0.46, jitter=0.45)
def ones(d, P):   # the same hat after a walk in the snow
    one(d, P); O = bpy.data.objects
    for lift, n, up, k in ((0.3, 5200, 0.12, 11), (1.0, 4600, 0.26, 12), (1.8, 3800, 0.40, 13)): snow([(O["hat"], lift)], n, 0.66, up=up, clump=0.075, thr=-0.12, seed=k)   # three layers: a soft heap, thick where the cloth lies flat
    snow([(O["band"], 3.9)], 1900, 0.55, up=0.42, clump=0.14, thr=0.0, seed=5)
def A2s(d, P):   # the same hat after a walk in the snow
    A2(d, P); O = bpy.data.objects; snow([(O["hat"], 0.5)], 4200, 0.62, up=0.28, clump=0.11, thr=0.0); snow([(O["band"], 3.6)], 1500, 0.55, up=0.45, clump=0.16, thr=0.05, seed=5)
def B2(d, P): B1(d, P)
def C2(d, P): C1(d, P, 26, 16, 2.1, 17)


ELEV = {"s8": 24, "s2": 10, "s9": 8, "s4": 6}
if __name__ == "__main__":
    src, out, px, smp = sys.argv[1], sys.argv[2], float(sys.argv[3]), int(sys.argv[4]); os.makedirs(out, exist_ok=True)
    for n in sys.argv[5:]:
        t = time.time(); reset(smp); light(); camera(BOX, px, ELEV.get(n, 8)); ball(50.3); d = np.load(src + "/" + n.rstrip("s") + ".npz" if n.endswith("s") and len(n) > 2 else src + "/" + n + ".npz"); (globals().get(n) or (ones if n.endswith("s") else one))(d, d["P"]); render(out + "/" + n + ".png"); print("done", n, round(time.time() - t, 1), flush=True)
