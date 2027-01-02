# PintsNow — the kit for drawn things that are real 3D (Blender as a Python module: pip install bpy, 5.3).
# Everything is made in BUTTON UNITS: the ÖL! button is a ball with its centre at (0, 0, 0) and radius 50. x = right, z = up, y = away
# from the eye. The camera has no perspective, so a picture can be laid on the button with a box [x0, y0, w, h] (y down, as in
# js/seasondress.js).
# THE LIGHT, the same for every thing: warm white from the UPPER LEFT in front (35 degrees left, 50 up), weak blue-violet from the
# right below (the night map), a thin light from behind on the right edge.
import bpy, math, os, sys
import numpy as np
from mathutils import Vector, Matrix

TAU = math.tau
RNG = np.random.default_rng(7)


def reset(samples=24, threads=2, res=(512, 512)):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    try: s.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception: pass
    s.cycles.max_bounces = 6; s.cycles.diffuse_bounces = 3; s.cycles.glossy_bounces = 3; s.cycles.transparent_max_bounces = 6
    s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = 0.03
    s.render.film_transparent = True
    s.render.threads_mode = "FIXED"; s.render.threads = int(os.environ.get("PN_THREADS", threads))
    s.view_settings.view_transform = "Standard"; s.view_settings.look = "None"
    s.render.resolution_x, s.render.resolution_y = res; s.render.resolution_percentage = 100
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"
    w = bpy.data.worlds.new("w"); s.world = w
    try: w.use_nodes = True
    except Exception: pass
    bg = [n for n in w.node_tree.nodes if n.type == "BACKGROUND"]
    bg = bg[0] if bg else w.node_tree.nodes.new("ShaderNodeBackground")
    bg.inputs[0].default_value = (0.62, 0.66, 0.95, 1); bg.inputs[1].default_value = 0.38
    return s


def sun(name, az, el, strength, color, angle):
    # az = degrees to the right of the eye line (negative = left), el = degrees up; the light shines towards the middle
    d = bpy.data.lights.new(name, "SUN"); d.energy = strength; d.color = color; d.angle = math.radians(angle)
    o = bpy.data.objects.new(name, d); bpy.context.collection.objects.link(o)
    a, e = math.radians(az), math.radians(el)
    v = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))   # from the middle to the light
    o.rotation_euler = v.to_track_quat("Z", "Y").to_euler()
    return o


def light(key=3.3, fill=0.55, rim=2.2):
    sun("key", -35, 50, key, (1.0, 0.955, 0.88), 22)
    sun("fill", 60, -12, fill, (0.62, 0.66, 1.0), 80)
    sun("rim", 140, 38, rim, (0.86, 0.92, 1.0), 16)


def room(elev=8.0, power=1.0, front=0.55, card=None, wall=None, strips=()):
    # what shiny things see (only for mirror rays): dark floor, violet air, a big soft lamp upper left, a thin cool strip right. Without it
    # gold is brown mud. Idea and numbers: the art director's pn_studio.py (the same room for all things of PintsNow)
    from mathutils import Euler
    def cam(az, up): a, e = math.radians(az), math.radians(up); v = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))); v.rotate(Euler((-math.radians(elev), 0, 0))); return np.array(v)
    H_, W_ = 128, 256; v = (np.arange(H_) + 0.5) / H_; u = (np.arange(W_) + 0.5) / W_; phi, E = np.meshgrid(-(u - 0.5) * 2 * np.pi, (v - 0.5) * np.pi); D = np.stack([np.cos(phi) * np.cos(E), np.sin(phi) * np.cos(E), np.sin(E)], -1)
    up = Vector((0, 0, 1)); up.rotate(Euler((-math.radians(elev), 0, 0))); t = (np.arcsin(np.clip(D @ np.array(up), -1, 1)) / (np.pi / 2))[..., None]
    img = 0.75 * np.where(t > 0, (1 - t) * np.array([0.30, 0.29, 0.55]) + t * np.array([0.42, 0.46, 0.75]), (1 + t) * np.array([0.17, 0.16, 0.31]) + (-t) * np.array([0.015, 0.02, 0.06]))
    def lamp(az, e, half, edge, col, pw): ang = np.degrees(np.arccos(np.clip(D @ cam(az, e), -1, 1))); return np.clip((half + edge - ang) / edge, 0, 1)[..., None] ** 1.5 * np.array(col) * pw
    img = img + lamp(-35, 42, 20, 14, (1.0, 0.95, 0.86), 4.5) + lamp(115, 18, 9, 9, (0.8, 0.88, 1.0), 2.2) + lamp(-100, 10, 10, 14, (0.95, 0.75, 0.9), 0.8) + lamp(-10, 16, 14, 30, (1.0, 0.86, 0.62), front)
    if card: img = img + lamp(card[0], card[1], 16, 34, (1.0, 0.90, 0.70), card[2])   # a reflector card, as a photographer does: a flat side that is turned by x degrees mirrors what stands at 2x
    # in the eyes of the camera: degrees to the right and up. wall = (az, el, half, edge, power): a large soft light. strips = [(az, half width, el from, el to, power)]:
    # a tall thin lamp gives ONE clean band of light on each round leg
    e0 = math.radians(elev); to_ = np.array([0, -math.cos(e0), math.sin(e0)]); up_ = np.array([0, math.sin(e0), math.cos(e0)]); AZ = np.degrees(np.arctan2(D[..., 0], D @ to_)); EL = np.degrees(np.arcsin(np.clip(D @ up_, -1, 1)))
    if wall: img = img + lamp(wall[0], wall[1], wall[2], wall[3], (1.0, 0.90, 0.68), wall[4])
    for a0, hw, lo, hi, pw in strips: k_ = np.clip((hw + 3 - np.abs(AZ - a0)) / 3, 0, 1) * np.clip((EL - lo) / 10, 0, 1) * np.clip((hi - EL) / 10, 0, 1); img = img + k_[..., None] * np.array([1.0, 0.95, 0.84]) * pw
    px = np.ones((H_, W_, 4), np.float32); px[..., :3] = img * power; im = bpy.data.images.new("room", W_, H_, float_buffer=True); im.colorspace_settings.name = "Non-Color"; im.pixels.foreach_set(px.reshape(-1)); im.pack()
    nt = bpy.context.scene.world.node_tree; air = [n for n in nt.nodes if n.type == "BACKGROUND"][0]; out = [n for n in nt.nodes if n.type == "OUTPUT_WORLD"]; out = out[0] if out else nt.nodes.new("ShaderNodeOutputWorld")
    e_ = nt.nodes.new("ShaderNodeTexEnvironment"); e_.image = im; b = nt.nodes.new("ShaderNodeBackground"); lp = nt.nodes.new("ShaderNodeLightPath"); mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(e_.outputs[0], b.inputs[0]); nt.links.new(lp.outputs["Is Glossy Ray"], mx.inputs[0]); nt.links.new(air.outputs[0], mx.inputs[1]); nt.links.new(b.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs[0])


def camera(box, px_per_unit, elev=8.0):
    x0, y0, w, h = box
    s = bpy.context.scene
    s.render.resolution_x = round(w * px_per_unit); s.render.resolution_y = round(h * px_per_unit)
    c = bpy.data.cameras.new("cam"); c.type = "ORTHO"; c.sensor_fit = "HORIZONTAL"; c.ortho_scale = w; c.clip_end = 5000
    o = bpy.data.objects.new("cam", c); bpy.context.collection.objects.link(o); s.camera = o
    e = math.radians(elev); up = Vector((0, math.sin(e), math.cos(e))); to = Vector((0, -math.cos(e), math.sin(e)))
    t = Vector((1, 0, 0)) * (x0 + w / 2) + up * -(y0 + h / 2)
    o.location = t + to * 1000; o.rotation_euler = (math.pi / 2 - e, 0, 0)
    return o


def render(path):
    bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)


# ---------- materials ----------
def srgb(h):
    h = h.lstrip("#"); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v) + (1.0,)


def mat(name, color, rough=0.8, sheen=0.0, sss=0.0, metal=0.0, coat=0.0, spec=0.5, bump=None, sheen_tint=None, emission=None):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    nt = m.node_tree
    p = [n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"]
    if p: p = p[0]
    else:
        p = nt.nodes.new("ShaderNodeBsdfPrincipled"); out = nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(p.outputs[0], out.inputs[0])
    I = p.inputs
    def put(k, v):
        if k in I: I[k].default_value = v
    put("Base Color", srgb(color) if isinstance(color, str) else color); put("Roughness", rough); put("Metallic", metal)
    put("Sheen Weight", sheen); put("Sheen Roughness", 0.45); put("Coat Weight", coat); put("Coat Roughness", 0.12); put("Specular IOR Level", spec)
    if sheen_tint: put("Sheen Tint", srgb(sheen_tint))
    if sss: put("Subsurface Weight", sss); put("Subsurface Radius", (2.2, 0.9, 0.6)); put("Subsurface Scale", 1.0)
    if emission: put("Emission Color", srgb(emission[0])); put("Emission Strength", emission[1])
    if bump:   # (scale, strength, distance): a fine grain
        t = nt.nodes.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = bump[0]; t.inputs["Detail"].default_value = 3
        g = nt.nodes.new("ShaderNodeTexCoord"); nt.links.new(g.outputs["Object"], t.inputs["Vector"])
        b = nt.nodes.new("ShaderNodeBump"); b.inputs["Strength"].default_value = bump[1]; b.inputs["Distance"].default_value = bump[2]
        nt.links.new(t.outputs[0], b.inputs["Height"]); nt.links.new(b.outputs[0], I["Normal"])
    return m


def hairmat(name, color, rough=0.9, trans=0.35, glow=0.0):
    # soft fur: diffuse + light that comes through. Cheap and without noise (the Principled Hair shader needs many more samples)
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    nt = m.node_tree
    for n in list(nt.nodes): nt.nodes.remove(n)
    d = nt.nodes.new("ShaderNodeBsdfDiffuse"); t = nt.nodes.new("ShaderNodeBsdfTranslucent"); x = nt.nodes.new("ShaderNodeMixShader"); o = nt.nodes.new("ShaderNodeOutputMaterial")
    d.inputs[0].default_value = srgb(color); t.inputs[0].default_value = srgb(color); x.inputs[0].default_value = trans
    nt.links.new(d.outputs[0], x.inputs[1]); nt.links.new(t.outputs[0], x.inputs[2])
    if glow:   # a little light of its own: white fur stays white in its own shadow
        e = nt.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = srgb(color); e.inputs[1].default_value = glow; a = nt.nodes.new("ShaderNodeAddShader"); nt.links.new(x.outputs[0], a.inputs[0]); nt.links.new(e.outputs[0], a.inputs[1]); nt.links.new(a.outputs[0], o.inputs[0])
    else: nt.links.new(x.outputs[0], o.inputs[0])
    return m


# ---------- shapes ----------
def mesh(name, V, F, m=None, smooth=True, sub=0):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in F]); me.update()
    if smooth: me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if m: me.materials.append(m)
    if sub: q = o.modifiers.new("s", "SUBSURF"); q.levels = sub; q.render_levels = sub
    return o


def grid(P, closed_u=True, cap0=False, cap1=False):
    # P[v][u] = points; faces between the rings
    nv, nu, _ = P.shape; V = P.reshape(-1, 3).tolist(); F = []
    for v in range(nv - 1):
        for u in range(nu if closed_u else nu - 1):
            a, b = v * nu + u, v * nu + (u + 1) % nu
            F.append((a, b, b + nu, a + nu))
    if cap0: V.append(P[0].mean(0)); k = len(V) - 1; F += [(k, (u + 1) % nu, u) for u in range(nu)]
    if cap1: V.append(P[-1].mean(0)); k = len(V) - 1; o = (nv - 1) * nu; F += [(k, o + u, o + (u + 1) % nu) for u in range(nu)]
    return V, F


def crom(pts, n):
    # a smooth line through the points (centripetal Catmull-Rom), n even steps along its length
    p = np.array(pts, float); p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1], p[i], p[i + 1], p[i + 2]
        t0 = 0; t1 = t0 + max(1e-6, np.linalg.norm(b - a)) ** 0.5; t2 = t1 + max(1e-6, np.linalg.norm(c - b)) ** 0.5; t3 = t2 + max(1e-6, np.linalg.norm(d - c)) ** 0.5
        for t in np.linspace(t1, t2, 40, endpoint=False):
            A1 = (t1 - t) / (t1 - t0) * a + (t - t0) / (t1 - t0) * b; A2 = (t2 - t) / (t2 - t1) * b + (t - t1) / (t2 - t1) * c; A3 = (t3 - t) / (t3 - t2) * c + (t - t2) / (t3 - t2) * d
            B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2; B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3
            out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    out.append(p[-2]); q = np.array(out); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; s = np.linspace(0, L[-1], n)
    return np.stack([np.interp(s, L, q[:, k]) for k in range(q.shape[1])], 1)


def frames(C, n0):
    # tangent, n1, n2 along a line without twist; n0 = the first sideways direction
    T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; N = np.zeros_like(C); n = np.array(n0, float)
    for i in range(len(C)):
        n = n - T[i] * n.dot(T[i]); n /= np.linalg.norm(n); N[i] = n
    return T, N, np.cross(T, N)


def rot(axis, deg): return np.array(Matrix.Rotation(math.radians(deg), 3, axis))


def ball(r=50.0, catcher=True):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=r); o = bpy.context.object; bpy.ops.object.shade_smooth()
    o.is_shadow_catcher = catcher
    o.data.materials.append(mat("ball", "#b01525", 0.5))
    return o


# ---------- fur: strands on a surface ----------
def surface(o, n, seed=1, keep=None):
    # n random points on the object (after its modifiers), with normals
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles()
    V = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get("co", V); V = V.reshape(-1, 3); M = np.array(o.matrix_world); V = V @ M[:3, :3].T + M[:3, 3]
    vn = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get("normal", vn); vn = vn.reshape(-1, 3) @ M[:3, :3].T
    t = np.zeros(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get("vertices", t); t = t.reshape(-1, 3); e.to_mesh_clear()
    a, b, c = V[t[:, 0]], V[t[:, 1]], V[t[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    g = np.random.default_rng(seed); k = g.choice(len(t), n, p=ar / ar.sum()); r1, r2 = np.sqrt(g.random(n)), g.random(n); w = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1)
    P = (V[t[k]] * w[:, :, None]).sum(1); N = (vn[t[k]] * w[:, :, None]).sum(1); N /= np.linalg.norm(N, axis=1)[:, None] + 1e-9
    if keep is not None: q = keep(P, N); P, N = P[q], N[q]
    return P, N


def vnoise(P, scale, seed=0):
    # smooth 3D noise vectors (-1..1): a sum of sines, no library
    g = np.random.default_rng(seed); out = np.zeros_like(P)
    for i in range(9):
        k = g.normal(size=3); k /= np.linalg.norm(k); f = scale * (0.6 + 1.5 * g.random()); out += np.sin((P @ k)[:, None] * f + g.random(3) * TAU) * g.normal(size=3)[None, :]
    return out / 3.0


def strands(name, P, N, length, radius, m, seg=5, lean=(0, 0, 0), clump=1.0, clump_scale=0.35, jitter=0.35, curl=0.0, var=0.4, seed=3, tip=0.15):
    # hair curves: each grows along the normal + a lean (comb) + soft noise (clumps) + a little chance
    n = len(P); g = np.random.default_rng(seed); L = length * (1 - var + var * 2 * g.random(n) * 0.5 + var * 0.5 * g.random(n)); L = np.maximum(L, length * 0.3)
    D = N + np.array(lean)[None, :] + clump * vnoise(P, clump_scale, seed) * 0.55 + jitter * g.normal(size=(n, 3)) * 0.5; D /= np.linalg.norm(D, axis=1)[:, None]
    B = np.cross(D, g.normal(size=(n, 3))); B /= np.linalg.norm(B, axis=1)[:, None]; G = np.array([0, 0, -1.0])
    t = np.linspace(0, 1, seg); pts = np.zeros((n, seg, 3))
    for i, u in enumerate(t): pts[:, i] = P + D * (L * u)[:, None] + B * (curl * L * np.sin(u * 2.6))[:, None] + G * (0.10 * L * u * u)[:, None]
    c = bpy.data.hair_curves.new(name); c.add_curves([seg] * n); c.points.foreach_set("position", pts.reshape(-1).astype(np.float32))
    r = np.tile(radius * (1 - (1 - tip) * t ** 1.5), n).astype(np.float32); c.points.foreach_set("radius", r)
    o = bpy.data.objects.new(name, c); bpy.context.collection.objects.link(o); c.materials.append(m)
    return o


def snow(objs, n=5200, size=0.62, lift=0.0, up=0.30, clump=0.15, thr=0.05, seed=11, soft=0):   # soft = 0.4: the grains melt into one soft heap (voxel size), and lonely grains go away
    # snow that fell on a thing: small soft grains in heaps, only where the surface looks up. objs = [(object, lift over its skin), ...]
    g = np.random.default_rng(seed); m = mat("snow", "#ffffff", 0.9, sss=0.3, spec=0.2, emission=("#dfeaff", 0.10)); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0, location=(0, 0, -900)); ico = bpy.context.object
    bv = np.array([v.co for v in ico.data.vertices]); bf = np.array([list(f.vertices) for f in ico.data.polygons]); V, F, k = [], [], 0
    for o, li in objs:
        P, N = surface(o, n * 3, seed=seed); h = vnoise(P, clump, seed)[:, 0]; w = np.clip((N[:, 2] - up) * 1.8, 0, 1) * np.clip((h - thr) * 2.2, 0, 1); q = (g.random(len(P)) < w) & (P[:, 1] < 14); P, N, h = P[q][:n], N[q][:n], h[q][:n]
        for p, nn, hh in zip(P, N, h): V.append(bv * size * (0.55 + 0.9 * g.random()) * np.array([1.15, 1.15, 0.8]) + p + nn * (li + lift + 0.35 * size * min(1, max(0, hh)) * g.random() * 2)); F.append(bf + k * len(bv)); k += 1
    if V and soft:
        c = np.array([v.mean(0) for v in V]); near = np.array([(np.linalg.norm(c - q, axis=1) < 2.4).sum() for q in c]) > 14; V = [v for v, k_ in zip(V, near) if k_]; F = [bf + i * len(bv) for i in range(len(V))]
    if V:
        o = mesh("snow", np.concatenate(V), np.concatenate(F), m)
        if soft: r = o.modifiers.new("r", "REMESH"); r.mode = "VOXEL"; r.voxel_size = soft; r.use_smooth_shade = True; q = o.modifiers.new("s", "SMOOTH"); q.factor = 0.5; q.iterations = 7
