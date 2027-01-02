# The golden Dala horse in Blender. python horse3d.py <dir with horse*.npz + paint-*.png> <out dir> <px wide on the phone> <samples> name ...
# Box: [-62, -112, 124, 124] in horse units (100 = height), feet at y = 0. The horse looks LEFT, so its face is in the light.
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
BOX = [-66, -116, 132, 132]; X0, Z0, W, H = -5, -3, 112, 106; MID = 51.0


def body(d, yaw, m, sx=1.0, name="horse"):
    V, F = d["V"] - np.array([MID, 0, 0]), d["F"]; uv = np.stack([(d["S"][:, 0] - X0) / W, (d["S"][:, 2] - Z0) / H], 1)
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set("co", (V @ rot("Z", yaw).T * sx).reshape(-1).astype(np.float32)); me.loops.add(len(F) * 3); me.loops.foreach_set("vertex_index", F.reshape(-1).astype(np.int32))
    me.polygons.add(len(F)); me.polygons.foreach_set("loop_start", np.arange(0, len(F) * 3, 3, dtype=np.int32)); me.update(calc_edges=True); me.polygons.foreach_set("use_smooth", [True] * len(F))
    u = me.uv_layers.new(name="side"); u.data.foreach_set("uv", uv[F.reshape(-1)].reshape(-1).astype(np.float32)); me.validate(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(m); return o


def painted(base, paint, gloss=0.28, height=0.5, coat=0.35):   # base = material under the paint, paint = picture with alpha. The paint lies a little higher than the wood
    nt = base.node_tree; b = [n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"][0]; out = [n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"][0]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(paint); t.extension = "CLIP"; t.interpolation = "Cubic"; q = nt.nodes.new("ShaderNodeBsdfPrincipled"); mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(t.outputs["Color"], q.inputs["Base Color"]); q.inputs["Roughness"].default_value = gloss; q.inputs["Coat Weight"].default_value = coat; q.inputs["Coat Roughness"].default_value = 0.2; q.inputs["Specular IOR Level"].default_value = 0.22
    bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.6; bp.inputs["Distance"].default_value = height; nt.links.new(t.outputs["Alpha"], bp.inputs["Height"]); nt.links.new(bp.outputs[0], q.inputs["Normal"])
    nt.links.new(t.outputs["Alpha"], mx.inputs[0]); nt.links.new(b.outputs[0], mx.inputs[1]); nt.links.new(q.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs[0]); return base


def engraved(base, paint, depth=1.3):   # the lines are cut in the metal
    nt = base.node_tree; b = [n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"][0]; t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(paint); t.extension = "CLIP"; t.interpolation = "Cubic"
    rgb = nt.nodes.new("ShaderNodeRGBToBW"); nt.links.new(t.outputs["Color"], rgb.inputs[0]); mu = nt.nodes.new("ShaderNodeMath"); mu.operation = "MULTIPLY"; nt.links.new(rgb.outputs[0], mu.inputs[0]); nt.links.new(t.outputs["Alpha"], mu.inputs[1])
    bp = nt.nodes.new("ShaderNodeBump"); bp.invert = True; bp.inputs["Strength"].default_value = 1.0; bp.inputs["Distance"].default_value = depth; nt.links.new(mu.outputs[0], bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"])
    c = nt.nodes.new("ShaderNodeMix"); c.data_type = "RGBA"; c.inputs[6].default_value = b.inputs["Base Color"].default_value; c.inputs[7].default_value = srgb("#8a4a0c"); nt.links.new(mu.outputs[0], c.inputs[0]); nt.links.new(c.outputs[2], b.inputs["Base Color"]); return base


def gold(rough=0.27, color="#f2b136", **k): return mat("gold", color, rough, metal=1.0, **k)
def floor(z=0.0):
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, z)); o = bpy.context.object; o.is_shadow_catcher = True; return o
def disc(r, y, th, m, seg=128, z=50.0, bev=1.5):
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=th, location=(0, y, z), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.data.materials.append(m); q = o.modifiers.new("b", "BEVEL"); q.width = bev; q.segments = 4; q.limit_method = "ANGLE"; bpy.ops.object.shade_smooth(); return o


def h1(S): floor(); body(np.load(S + "/horse0.npz"), 180, painted(gold(), S + "/paint-gold1.png"))
def h2(S): floor(); body(np.load(S + "/horse0.npz"), 212, painted(gold(), S + "/paint-gold1.png"))
def h3(S):   # the red horse on a gold coin
    g = gold(0.25); disc(57, 30, 7, g); disc(50, 26, 3.0, mat("enamel", "#1c2c63", 0.22, coat=0.6)); bpy.ops.mesh.primitive_torus_add(major_radius=54.5, minor_radius=3.2, major_segments=160, minor_segments=20, location=(0, 26, 50), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(g); bpy.ops.object.shade_smooth()
    o = body(np.load(S + "/horse0.npz"), 196, painted(mat("red", "#c3200f", 0.4, coat=0.3), S + "/paint-red1.png"), 0.76); o.location = (0, 0, 13)
def h4(S): floor(); body(np.load(S + "/horse4.npz"), 208, painted(gold(), S + "/paint-gold0.png"))
def h5(S):   # a statuette: solid gold, cut lines, a wooden foot
    floor(); o = body(np.load(S + "/horse0.npz"), 205, engraved(gold(0.22), S + "/paint-engrave1.png"), 0.86); o.location = (0, 0, 15)
    w = mat("foot", "#7d1520", 0.3, coat=0.5)
    for h, z, sx, sy in ((9, 4.5, 104, 46), (6, 12, 94, 37)): bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, z)); q = bpy.context.object; q.scale = (sx, sy, h); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); q.rotation_euler = (0, 0, math.radians(25)); q.data.materials.append(w); b = q.modifiers.new("b", "BEVEL"); b.width = 2; b.segments = 4; bpy.ops.object.shade_smooth()
def h6(S):   # an enamel pin: flat, a thick gold edge, red field
    import horse_flat; horse_flat.pin(S, gold(0.25), mat("enamel", "#c81e16", 0.16, coat=0.8))
def h7(S):   # a foil balloon like the golden 2027
    body(np.load(S + "/horse7.npz"), 200, mat("foil", "#ffc02e", 0.16, metal=0.95, coat=0.5))
def h9(S):   # only the head, large
    o = body(np.load(S + "/horse0.npz"), 205, painted(gold(), S + "/paint-gold1.png"), 2.05); o.location = (62, 0, -92)
def h10(S): floor(); body(np.load(S + "/horse10.npz"), 207, painted(gold(0.24, "#f0ac30"), S + "/paint-gold0.png"))

# ---------- the best three ----------
def gilt(): return mat("gilt", "#ffbd38", 0.27, metal=0.72, coat=0.25, bump=(0.07, 0.10, 2.2))   # gold paint: it mirrors the room AND takes the lamp, so it never gets brown
def coin(r=52, y=24, z=52):   # a brass coin with a rim of pearls
    g = mat("coin", "#ffbd38", 0.25, metal=0.75, coat=0.25); disc(r, y, 6, g, z=z, bev=2.2); disc(r - 5.5, y - 2.4, 2.4, mat("field", "#ffc95a", 0.40, metal=0.55), z=z, bev=0.8)
    for i in range(44): a = TAU * i / 44; bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1.7, location=((r - 2.9) * math.sin(a), y - 3.2, z + (r - 2.9) * math.cos(a))); bpy.ops.object.shade_smooth(); bpy.context.object.data.materials.append(g)
def P1(S): body(np.load(S + "/horseB.npz"), 203, painted(gilt(), S + "/paint-gold3.png", 0.5, 0.7, 0.06))
def P2(S): body(np.load(S + "/horseA.npz"), 199, painted(gilt(), S + "/paint-gold3.png", 0.5, 0.7, 0.06))
def P3(S): coin(); o = body(np.load(S + "/horseB.npz"), 199, painted(mat("red", "#c81e1c", 0.38, coat=0.22), S + "/paint-red3.png", 0.5, 0.7, 0.06), 0.92)
# the judge of 2 January took P2 (the real form) and asked for: a body as light as the neck, no patches, one clean band of light on the back and on each leg
GV = {"G1": (0.62, "#ffc548", 0.80, 3.0, 5), "G2": (0.72, "#ffc548", 1.05, 3.0, 5), "G3": (0.62, "#ffc84e", 0.95, 4.0, 8), "G4": (0.45, "#ffc238", 0.90, 3.5, 6), "gold": (0.70, "#ffc64a", 1.0, 4.2, 7)}   # metal, colour, wall, strip, its half width
def gilt2(n): m, c, *_ = GV[n]; return mat("gilt", c, 0.27, metal=m, coat=0.25)
def _G(n): return lambda S: body(np.load(S + "/horse0.npz"), 199, painted(gilt2(n), S + "/paint-gold3.png", 0.5, 0.7, 0.06))
G1, G2, G3, G4 = (_G(n) for n in ("G1", "G2", "G3", "G4")); globals()["gold_"] = _G("gold")
def red(S): body(np.load(S + "/horse0.npz"), 199, painted(mat("red", "#c81e1c", 0.38, coat=0.22), S + "/paint-red3.png", 0.5, 0.7, 0.06))   # the red one that runs over the map from right to left: it looks the way it runs (the old drawing ran backwards)

ELEV = {"gold": 9, "G1": 9, "G2": 9, "G3": 9, "G4": 9, "red": 9, "P1": 9, "P2": 9, "P3": 8, "h1": 8, "h2": 15, "h3": 8, "h4": 15, "h5": 12, "h6": 0, "h7": 10, "h9": 8, "h10": 15}
if __name__ == "__main__":
    src, out, px, smp = sys.argv[1], sys.argv[2], float(sys.argv[3]), int(sys.argv[4]); os.makedirs(out, exist_ok=True)
    for n in sys.argv[5:]:
        t = time.time(); reset(smp); light(); camera(BOX, px * 3 / BOX[2], ELEV.get(n, 12)); (room(9, front=0.45, wall=(38, 14, 26, 34, GV[n][2]), strips=[(-24, GV[n][4], -40, 55, GV[n][3])]) if n in GV else room(ELEV.get(n, 12), front=0.55, card={"P1": (46, 20, 1.5), "P2": (38, 20, 1.5), "P3": (38, 20, 0.7), "red": (40, 20, 0.7)}.get(n))); (globals()["gold_"] if n == "gold" else globals()[n])(src); render(out + "/" + n + ".png"); print("done", n, round(time.time() - t, 1), flush=True)
