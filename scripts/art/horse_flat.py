# the horse as an enamel pin (Blender) and as a flat drawing (SVG)
import sys, os, math, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def pin(S, goldm, red):
    import numpy as np, bpy; from kit import mesh, srgb; import horse_line as HL
    L = HL.line(); cx = 51
    def plate(pts, y0, y1, m, bev):   # a flat plate of the outline, standing
        c = bpy.data.curves.new("p", "CURVE"); c.dimensions = "2D"; c.fill_mode = "BOTH"; c.extrude = (y1 - y0) / 2; c.bevel_depth = bev; c.bevel_resolution = 3; s = c.splines.new("POLY"); s.points.add(len(pts) - 1); s.use_cyclic_u = True
        for p, (a, b) in zip(s.points, pts): p.co = (-(a - cx), b, 0, 1)
        o = bpy.data.objects.new("p", c); bpy.context.collection.objects.link(o); o.rotation_euler = (math.pi / 2, 0, 0); o.location = (0, (y0 + y1) / 2, 0); c.materials.append(m); return o
    plate(L, 0, 4, goldm, 2.6); o = plate(HL.inset(1.0), -5.0, -2.0, red, 0.5)
    nt = red.node_tree; b = [n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"][0]; t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(S + "/paint-red1.png"); t.extension = "CLIP"; g = nt.nodes.new("ShaderNodeNewGeometry"); sp = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(g.outputs["Position"], sp.inputs[0])
    def m(op, a, v, rev=False):
        n = nt.nodes.new("ShaderNodeMath"); n.operation = op; nt.links.new(a, n.inputs[1 if rev else 0]); n.inputs[0 if rev else 1].default_value = v; return n.outputs[0]
    u = m("DIVIDE", m("ADD", m("MULTIPLY", sp.outputs[0], -1), cx + 5), 112); v = m("DIVIDE", m("ADD", sp.outputs[2], 3), 106); cb = nt.nodes.new("ShaderNodeCombineXYZ"); nt.links.new(u, cb.inputs[0]); nt.links.new(v, cb.inputs[1]); nt.links.new(cb.outputs[0], t.inputs["Vector"])
    mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.inputs[6].default_value = b.inputs["Base Color"].default_value; nt.links.new(t.outputs["Color"], mx.inputs[7]); nt.links.new(t.outputs["Alpha"], mx.inputs[0]); nt.links.new(mx.outputs[2], b.inputs["Base Color"])


def svg(out, px):
    import horse, horsepaint as hp
    L = horse.smooth_line(horse.SIDE, 6); d = "M" + "L".join("%.1f %.1f" % (a, 100 - b) for a, b in L) + "Z"; inner = hp.harness("gold", 0); inner = inner[inner.index(">") + 1:-6]
    s = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -16 132 132" width="%d" height="%d"><defs><linearGradient id="g" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset=".5" stop-color="#f4b833"/><stop offset="1" stop-color="#c47f12"/></linearGradient><clipPath id="c"><path d="%s"/></clipPath></defs>'
         '<g transform="translate(102 0) scale(-1 1)"><path d="%s" fill="#2a1205" stroke="#2a1205" stroke-width="7" stroke-linejoin="round"/><path d="%s" fill="url(#g)"/><g clip-path="url(#c)">%s<path d="%s" fill="none" stroke="#fff6cf" stroke-width="3" opacity=".55" transform="translate(1.6 2.2)"/></g></g></svg>') % (px, px, d, d, d, inner, d)
    open(out + ".svg", "w").write(s); subprocess.run(["rsvg-convert", out + ".svg", "-o", out], check=True)


if __name__ == "__main__":
    svg(sys.argv[1], int(sys.argv[2]))
