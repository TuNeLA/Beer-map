# Usage: python3 scripts/objs.py docs/season/obj   (needs shapely; only for making the files, not for the app)
# It writes only the objects whose file is already there (or all: --all), so the app holds no file that nothing shows.
# All map objects as prisms (fill-extrusion). Two kinds: "lie" = a layered picture on the ground (100 units high), "stack" = slices of a real body (metres).
# x right (east), y up (north). part = (geometry, base, height, colour, emissive, fx). fx: 0 still, 1-3 = twinkle groups.
import math, json, random, sys, os
from shapely.geometry import Polygon, MultiPolygon, LineString, Point, box
from shapely.ops import unary_union
from shapely import affinity as A
TAU = math.pi * 2
GOLD, GOLD2, GOLD3, NAVY, RED, RED2 = "#ffc23a", "#b06a12", "#ffeaa8", "#101b45", "#e0262f", "#8f1119"

def circ(x, y, r, n=8): return Point(x, y).buffer(r, quad_segs=n)
def ell(x, y, rx, ry, rot=0, n=8): return A.translate(A.rotate(A.scale(Point(0, 0).buffer(1, quad_segs=n), rx, ry, origin=(0, 0)), rot, origin=(0, 0)), x, y)
def rect(x0, y0, x1, y1, r=0):
    return box(x0 + r, y0 + r, x1 - r, y1 - r).buffer(r, quad_segs=4) if r else box(x0, y0, x1, y1)
def poly(*p): return Polygon(p).buffer(0)
def line(p, w, cap="round"): return LineString(p).buffer(w / 2, quad_segs=5, cap_style=cap, join_style="round")
def taper(p, w0, w1): return unary_union([Polygon([(0, 0)])] if 0 else [LineString([p[i], p[i + 1]]).buffer((w0 + (w1 - w0) * i / max(1, len(p) - 2)) / 2, quad_segs=4) for i in range(len(p) - 1)])
def arc(cx, cy, rx, ry, a0, a1, n=18): return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + ry * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
def star(n, R, r, rot=90, x=0, y=0): return Polygon([(x + math.cos(math.radians(rot + i * 180 / n)) * (r if i % 2 else R), y + math.sin(math.radians(rot + i * 180 / n)) * (r if i % 2 else R)) for i in range(2 * n)])
def smooth(g, a): return g.buffer(a, quad_segs=5).buffer(-2 * a, quad_segs=5).buffer(a, quad_segs=5)
def ngon(x, y, r, n, rot=0): return Polygon([(x + r * math.cos(rot + TAU * i / n), y + r * math.sin(rot + TAU * i / n)) for i in range(n)])
def drop(x, y, w, h): return Polygon([(x + w / 2 * math.sin(t) * (1 if 1 else 0) * (0.55 + 0.45 * math.cos(t * 0.5)) * 1.25, y + h * (0.42 - 0.5 * math.cos(t)) + h * 0.08) for t in [TAU * i / 20 for i in range(20)]]).buffer(0)
def flame(x, y, w, h):   # a candle flame: round below, a tip on top
    b = [(x + w / 2 * math.cos(a), y + w / 2 + w / 2 * math.sin(a)) for a in [math.pi * (1 - i / 9) + math.pi * (1 if 1 else 0) for i in range(10)]]
    return Polygon(b + [(x + w * 0.36, y + w * 0.95), (x + w * 0.1, y + h * 0.82), (x, y + h), (x - w * 0.1, y + h * 0.82), (x - w * 0.36, y + w * 0.95)]).buffer(0)

class Obj:
    def __init__(s, kind, note=""): s.kind, s.parts, s.note, s.glow, s.fw = kind, [], note, None, 0
    def add(s, g, b, h, c, e=0.85, fx=0, fg=0, fw=0):
        if not g.is_empty: s.parts.append([g, b, h, c, e, fx, fg, fw])
        return s
    def coin(s, r=64, plate=NAVY, rim="#ffcf6e", lamps=28, lampc=("#fff4d0", "#ffd27a", "#ff6a5a")):
        s.add(circ(0, 0, r, 12), 0, 1.6, rim, 0.9, fg=34); s.add(circ(0, 0, r - 2, 12), 0, 2.0, plate, 0.75)
        for i in range(lamps): a = TAU * i / lamps; s.add(ngon((r - 1) * math.cos(a), (r - 1) * math.sin(a), 1.7, 6), 0, 4.4, lampc[i % 3], 1, 1 + i % 3)
        return s
    def board(s, w, h, plate=NAVY, rim="#ffcf6e", r=20, step=21):
        s.add(rect(-w / 2, -h / 2, w / 2, h / 2, r), 0, 1.6, rim, 0.9, fg=34); s.add(rect(-w / 2 + 2, -h / 2 + 2, w / 2 - 2, h / 2 - 2, r - 2), 0, 2.0, plate, 0.75)
        ring = rect(-w / 2 + 1, -h / 2 + 1, w / 2 - 1, h / 2 - 1, r - 1).exterior; n = round(ring.length / step / 3) * 3
        for i in range(n): p = ring.interpolate(i / n, normalized=True); s.add(ngon(p.x, p.y, 1.7, 6), 0, 4.4, ("#fff4d0", "#ffd27a", "#ff6a5a")[i % 3], 1, 1 + i % 3)
        return s
    def puff(s, g, b, h, dark, light, inset=2.0, e=0.5, e2=0.88):   # body + cap: the "foil balloon" edge of the 2027 digits
        s.add(g, b, h - 2.4, dark, e, fw=8); return s.add(g.buffer(-inset, quad_segs=4), h - 2.4, h, light, e2)
O = {}
def halves(o, cx, cy, n, R, r, rot, b, h, light, dark, fx=0, e=0.9):   # star points cut in a light and a dark half = facets
    for i in range(n):
        a = math.radians(rot + 360 * i / n); w = math.pi / n; tip = (cx + R * math.cos(a), cy + R * math.sin(a)); c = (cx, cy)
        for sgn, col in ((1, light), (-1, dark)): o.add(Polygon([c, (cx + r * math.cos(a + sgn * w), cy + r * math.sin(a + sgn * w)), tip]).buffer(0), b, h, col, e, fx)

# ---------- 1. Orthodox Christmas (6-7 January) ----------
o = O["zirka"] = Obj("lie", "The eight-point star that carol singers carry on a pole (Ukraine, Serbia, Romania, Russia)").coin()
o.add(rect(-2.2, -60, 2.2, -10), 2, 6, "#8a5a2b", 0.6)
for s_, c_ in ((-1, RED), (1, "#2f9a4c")): o.add(line([(s_ * 5, -18), (s_ * 13, -30), (s_ * 9, -40), (s_ * 17, -52)], 5.5, "flat"), 2, 5, c_)
# gold, red and green: blue + gold reads as a flag, blue + red + white as an other one, and this star belongs to many countries
halves(o, 0, 9, 4, 37, 19, 45, 2, 9, "#ff6a55", "#b81f2b"); halves(o, 0, 9, 4, 46, 18, 90, 2, 12, "#ffd95e", "#e0941a")
for i in range(8): a = math.radians(90 + 45 * i); q = 47 if i % 2 == 0 else 38; o.add(circ(q * math.cos(a), 9 + q * math.sin(a), 3.4, 3), 2, 13.5, ("#ffffff", "#3fb35c")[i % 2], 0.9)
o.add(circ(0, 9, 18), 12, 14, "#1f6b3f"); o.add(circ(0, 9, 18).difference(circ(0, 9, 15)), 14, 15.2, RED, 0.95); o.add(star(8, 13, 6, 90, 0, 9), 14, 16, GOLD3, 1, 1); o.add(circ(0, 9, 3.6, 4), 16, 17.2, "#ffffff", 1)
o = O["candles"] = Obj("lie", "Thin honey-wax candles in a round tray with sand, as in an Orthodox church").coin()
o.add(ell(0, 6, 40, 34), 2, 2.5, "#2a2350", 0.9); o.add(ell(0, 10, 27, 24), 2.5, 3.0, "#4a3050", 0.95)
for x, y, hh in ((-24, -24, 22), (-12, -26, 33), (0, -27, 42), (12, -26, 29), (24, -24, 37)):
    o.add(rect(x - 2.6, y, x + 2.6, y + hh, 1), 3, 8, "#e0a63c", 0.8); o.add(rect(x - 2.6, y + 1, x - 0.9, y + hh - 1), 8, 8.6, "#f7cf7a", 0.95); top = y + hh + 1
    o.add(flame(x, top, 9.5, 16), 8, 10, "#ff8a1e", 1, 1 + (int(x) // 12) % 3); o.add(flame(x, top + 1, 6, 11), 10, 11.5, "#ffd257", 1); o.add(flame(x, top + 1.5, 3, 6), 11.5, 12.4, "#fffbe6", 1)
bowl = ell(0, -24, 38, 24).intersection(box(-60, -60, 60, -24)); o.puff(bowl, 2, 11, "#8a5a0c", "#e5a52a"); o.add(ell(0, -24, 38, 6), 3, 9.5, "#d8c08c", 0.8); o.add(rect(-12, -52, 12, -46.5, 2), 2, 8, "#c98a16")

# ---------- 1b. Tjugondag Knut (13 January, Sweden and Finland): the straw goat, and the tree that goes out ----------
STR, STR2, STR3 = "#f2c860", "#a06a1a", "#ffe9a8"
def band(o, a, b, w, z, c=RED): o.add(line([a, b], w, "flat"), z, z + 1.8, c, 0.95); o.add(line([a, b], w * 0.3, "flat"), z + 1.8, z + 2.2, "#ff9a8f", 1)
o = O["bock"] = Obj("lie", "The Christmas goat of straw with red ribbons (Sweden, Finland)").coin(plate="#14351f")
o.add(circ(0, 0, 61.5, 12).intersection(unary_union([ell(-16, -62, 60, 21), ell(32, -62, 46, 19)])), 2, 3.4, "#dfe9ff", 0.9)
for x0, x1, k in ((-20, -26, 0.9), (17, 13, 0.9), (-27, -34, 1), (24, 27, 1)):   # the two far legs first
    b_ = 2 if k < 1 else 4; o.puff(taper([(x0, 0), ((x0 + x1) / 2, -22), (x1, -45)], 9.5, 6.4), b_, b_ + 9, STR2, STR if k == 1 else "#d9a640", 1.0); m_ = ((x0 + x1) / 2, -24); band(o, (m_[0] - 4.2, m_[1]), (m_[0] + 4.2, m_[1]), 3.4, b_ + 9)
tail = unary_union([taper([(-32, 6), (-40, 12 + i * 4), (-46 + i * 2.4, 18 + i * 5.5)], 5, 1.6) for i in range(4)]); o.puff(tail, 4, 12, STR2, STR3, 0.7)
bundle = smooth(unary_union([ell(-3, 3, 33, 14), rect(-32, -8, 27, 14, 8)]), 2); o.puff(bundle, 2, 16, STR2, STR, 1.6)
for i in range(6): o.add(line([(-31 + i, -6 + i * 3.7), (26 - i * 0.6, -6.5 + i * 3.9)], 0.9, "flat").intersection(bundle.buffer(-2.4)), 16, 16.6, "#c48a2c" if i % 2 else STR3, 0.95)
neck = taper([(20, 4), (28, 18), (33, 30)], 17, 12); o.puff(neck, 4, 17, STR2, STR, 1.4)
head = smooth(unary_union([ell(37, 32, 9.5, 7.6, -12), taper([(38, 32), (50, 26)], 12, 7.4)]), 1); o.puff(head, 6, 19, STR2, STR3, 1.3)
def sh(r, w0, w1, dx=0, dy=0): return taper([(17 + dx + r * 1.12 * math.cos(math.radians(a)), 33 + dy + r * math.sin(math.radians(a))) for a in range(4, 190, 11)], w0, w1)
o.puff(sh(20, 7, 3, -4, 1.5), 8, 14, STR2, "#d9a640", 0.9); HN = sh(20, 7.4, 3); o.puff(HN, 10, 19, STR2, STR, 0.9)
for a in (28, 62, 96, 130): r_ = math.radians(a); band(o, (17 + 15.6 * 1.12 * math.cos(r_), 33 + 15.6 * math.sin(r_)), (17 + 24.4 * 1.12 * math.cos(r_), 33 + 24.4 * math.sin(r_)), 3.6, 19)
o.puff(smooth(poly((30, 36), (20, 33.5), (19, 29), (31, 31)), 0.8), 14, 21, STR2, STR3, 0.8)
for i in range(4): o.add(taper([(43 - i * 2.2, 23 - i * 0.4), (42 - i * 2.6, 14), (39 - i * 3, 6 - (i % 2) * 2)], 2.6, 1), 8, 15, STR3 if i % 2 else "#e0b24a", 0.95)
o.add(circ(40, 33.6, 1.7, 4), 19, 20, "#3a2410", 0.9); o.add(line([(48.6, 24.6), (52, 25.8)], 1.1), 19, 19.8, "#7a4a12", 0.9)
for x_ in (-22, -3, 15): band(o, (x_, -12), (x_, 18), 4.6, 16)
band(o, (18.5, 18), (34.5, 9.5), 4.8, 17)
for s_ in (-1, 1): o.add(smooth(poly((27, 13.5), (27 + s_ * 11, 20), (27 + s_ * 12.5, 8)), 0.9), 18, 21.5, RED, 0.95); o.add(taper([(27, 12), (27 + s_ * 4, 2), (27 + s_ * 7, -6)], 3.4, 3.4), 18, 20.5, "#b81f2b", 0.95)
o.add(circ(27, 13.5, 3, 4), 20, 23, "#ff6a55", 1); o.add(circ(27, 4.6, 2.9, 4), 19, 23, GOLD, 1, 1)
for x, y, f in ((-44, 34, 1), (-20, 47, 2), (47, -22, 3), (-48, -6, 2), (4, -38, 1)): o.add(star(6, 2.6, 1.1, 90, x, y), 2, 5, "#ffffff", 1, f)

o = O["gran"] = Obj("lie", "Knut: the tree is thrown out. It lies in the snow, the star fell off, needles all round").coin(plate="#1b2450")
o.add(ell(-2, -14, 56, 30, 0, 10), 2, 3.2, "#c3d2f5", 0.9); o.add(ell(-4, -12, 50, 25, 0, 10), 3.2, 4, "#eef4ff", 0.95)
ROT = -72; TR = lambda g: A.translate(A.rotate(g, ROT, origin=(0, 0)), -2, 0)
o.puff(TR(rect(-4, -54, 4, -36, 1)), 4, 10, "#4a2c12", "#8a5a2b", 1)
T_ = ((-38, 30, 27), (-20, 25, 24), (-2, 20, 21), (14, 14.5, 19))   # from the foot to the top: y, half width, height
for i, (y, w, h_) in enumerate(T_):
    n_ = 6 - i // 2; edge = [(-w + 2 * w * k / n_, y + (0 if k % 2 == 0 else 4.4)) for k in range(n_ + 1)]
    g = Polygon([(0, y + h_ + 6)] + [(-w * 0.52, y + h_ * 0.5)] + edge + [(w * 0.52, y + h_ * 0.5)]).buffer(0); z = 4 + i * 3; o.puff(TR(smooth(g, 0.8)), z, z + 8, "#0f3f22", ("#1f7a3c", "#25893f")[i % 2], 1.6)
    o.add(TR(Polygon([(0, y + h_ + 5), (-w * 0.5, y + h_ * 0.5), (-w * 0.8, y + 4.5), (-w * 0.2, y + h_ * 0.42)]).buffer(0)).intersection(TR(g.buffer(-2.2))), z + 8, z + 8.7, "#3fae58", 0.95)
for x, y, c, f in ((-12, -24, "#ff5a4a", 1), (11, -8, "#ffd257", 2), (-5, 8, "#6fc3ff", 3)): p_ = TR(Point(x, y)); o.add(circ(p_.x, p_.y, 3.4, 4), 14, 22, c, 1, f); o.add(circ(p_.x - 1, p_.y + 1, 1.1, 3), 22, 22.8, "#ffffff", 1)
for x, y, c in ((-30, -34, "#ff5a4a"), (30, -30, "#ffd257")): o.add(circ(x, y, 3.6, 4), 4, 9, c, 1); o.add(circ(x - 1, y + 1.1, 1.1, 3), 9, 9.8, "#ffffff", 1)
o.add(A.rotate(star(5, 10.5, 4.6, 90, 40, 27), 16, origin=(40, 27)), 2, 8, "#e08a14", 0.8); o.add(A.rotate(star(5, 8.6, 3.7, 90, 40, 27), 16, origin=(40, 27)), 8, 9.6, "#ffd95e", 1, 2)
rn = random.Random(3)
for i in range(30):
    a = rn.uniform(0, TAU); r_ = rn.uniform(0.62, 1.0); x, y = -2 + 50 * r_ * math.cos(a), -14 + 25 * r_ * math.sin(a); q = rn.uniform(0, math.pi); o.add(line([(x - 2.1 * math.cos(q), y - 2.1 * math.sin(q)), (x + 2.1 * math.cos(q), y + 2.1 * math.sin(q))], 1.1), 4, 5, ("#1f7a3c", "#2c9a4c")[i % 2], 0.9)
for k in range(3): o.add(line(arc(-4, 4, 40 + k * 7, 34 + k * 5, 112 - k * 2, 138 - k * 4, 6), 1.7), 2, 4, "#8fa6e8", 0.9)   # it just landed

# ---------- 2. Lunar New Year (from 6 February 2027, year of the goat) ----------
o = O["lantern"] = Obj("stack", "One hanging lantern, real metres. It floats: base 4.2 m. A string = many of them")
for z0, z1, r, c, e, fx in ((3.0, 4.4, 0.35, GOLD, 0.9, 0), (4.2, 4.7, 1.0, GOLD, 0.9, 0), (4.7, 5.3, 1.7, "#d81f2a", 0.95, 0), (5.3, 7.1, 2.2, "#f5342f", 1, 1), (7.1, 7.7, 1.7, "#d81f2a", 0.95, 0), (7.7, 8.2, 1.0, GOLD, 0.95, 0), (8.2, 8.4, 0.45, GOLD3, 1, 0)): o.add(ngon(0, 0, r, 12), z0, z1, c, e, fx)
o = O["lanterns"] = Obj("stack", "A wire across a street with three lanterns (x = across the street). Real metres, scale 1")
o.add(rect(-11.5, -0.16, 11.5, 0.16), 11.6, 11.9, "#3a2c3a", 0.6)
for k_, x_ in enumerate((-7.6, 0, 7.6)):
    for z0, z1, r, c, e, fx in ((4.0, 6.2, 0.5, GOLD, 0.9, 0), (6.0, 6.6, 1.5, GOLD, 0.9, 0), (6.6, 7.4, 2.6, "#d81f2a", 0.95, 0), (7.4, 9.8, 3.3, "#f5342f", 1, 1 + k_), (9.8, 10.6, 2.6, "#d81f2a", 0.95, 0), (10.6, 11.3, 1.5, GOLD, 0.95, 0), (11.3, 11.6, 0.7, GOLD3, 1, 0)): o.add(ngon(x_, 0, r, 12), z0, z1, c, e, fx)
def redlantern(o, x, y, k, b, fx):
    o.add(line([(x, y + 9 * k), (x, y + 13 * k)], 0.9), b - 1, b, GOLD); o.add(ell(x, y, 9.5 * k, 7.8 * k, 0, 6), b, b + 3, "#e0262f", 1, fx); o.add(ell(x, y, 5.6 * k, 7.8 * k, 0, 6), b + 3, b + 3.8, "#ff5548", 1); o.add(ell(x, y, 1.9 * k, 7.8 * k, 0, 5), b + 3.8, b + 4.5, "#ff8d6a", 1)
    for s_ in (1, -1): o.add(rect(x - 4.2 * k, y + s_ * 7.6 * k - 1.3 * k, x + 4.2 * k, y + s_ * 7.6 * k + 1.3 * k), b + 3, b + 5, GOLD, 0.95)
    o.add(poly((x - 1.3 * k, y - 8 * k), (x + 1.3 * k, y - 8 * k), (x + 2.1 * k, y - 16 * k), (x - 2.1 * k, y - 16 * k)), b, b + 2.6, GOLD, 0.95)
o = O["gate"] = Obj("lie", "Paifang: 4 pillars, 3 openings, 3 roofs with lifted corners. The sign stays empty: we do not write letters that we cannot check").board(150, 112)
for x, t, w in ((-52, 2, 6), (-20, 22, 7), (20, 22, 7), (52, 2, 6)): o.puff(rect(x - w / 2, -40, x + w / 2, t), 2, 9.5, RED2, RED, 1.2); o.puff(rect(x - w, -46, x + w, -37, 1), 2, 10, "#5b6178", "#b4bacb", 1.3)
for s_ in (-1, 1): o.add(rect(min(s_ * 20, s_ * 55), -9, max(s_ * 20, s_ * 55), -4.5), 8, 11, RED); o.add(rect(min(s_ * 23, s_ * 49), -3.5, max(s_ * 23, s_ * 49), 1), 6, 10, "#2f6fd0")
o.add(rect(-23, 4, 23, 8.5), 8, 11, RED); o.add(rect(-23, 18.5, 23, 22.5), 8, 11, RED); o.add(rect(-15, 9, 15, 18, 1), 7, 11.5, GOLD); o.add(rect(-13, 10.5, 13, 16.5, 1), 11.5, 12, "#15296a", 0.9); o.add(rect(-9, 12.4, 9, 14.6, 1), 12, 12.8, GOLD3, 1, 2)
def roof(o, x, y, w, k, b):
    lo = [(x - w, y + 7 * k), (x - w * 0.8, y + 2.6 * k), (x - w * 0.5, y + 0.6 * k), (x, y), (x + w * 0.5, y + 0.6 * k), (x + w * 0.8, y + 2.6 * k), (x + w, y + 7 * k)]; hi = [(x + w * 0.72, y + 12 * k), (x + w * 0.4, y + 11 * k), (x - w * 0.4, y + 11 * k), (x - w * 0.72, y + 12 * k)]
    g = poly(*lo, *hi); o.add(g, b, b + 4, "#1f7a52", 0.7, fw=6); q = g.buffer(-1.0)
    for i in range(-5, 6): o.add(line([(x + i * w * 0.155, y - 1), (x + i * w * 0.13, y + 13 * k)], 1.5 * k, "flat").intersection(q), b + 4, b + 5, "#4cc98c", 0.9)
    o.add(line(lo, 2.2 * k).intersection(box(-90, -90, 90, 90)), b + 4, b + 6, GOLD, 0.95); o.add(line([hi[3], hi[2], hi[1], hi[0]], 2.6 * k), b + 4, b + 7, GOLD, 0.95)
    for s_ in (-1, 1): o.add(circ(x + s_ * w * 0.74, y + 13.4 * k, 1.9 * k, 3), b + 4, b + 8, GOLD3, 1)
roof(o, -44, 3, 24, 0.9, 11); roof(o, 44, 3, 24, 0.9, 11); roof(o, 0, 24, 33, 1.15, 12)
redlantern(o, 0, -11, 0.82, 9, 1); redlantern(o, -36, -22, 0.68, 9, 2); redlantern(o, 36, -22, 0.68, 9, 3)
o = O["goat"] = Obj("lie", "The goat of 2027 as a gold paper-cut on a red coin").coin(plate="#a80f1c")
body = unary_union([ell(-8, -1, 26, 12.5, 4), ell(13, 2, 13, 14.5, -14), poly((7, 11), (25, -3), (38, 25), (24, 32)), ell(33.5, 30, 10.5, 7.4, -22), ell(42, 25.6, 6.2, 4.4, -24), taper([(-30, 6), (-37, 14), (-43, 15)], 7, 2.6),
    ell(-25, -7, 10, 11, 20), taper([(-27, -10), (-34, -22), (-28, -32), (-31, -44)], 10, 4.6), taper([(-17, -8), (-19, -22), (-13, -32), (-15, -44)], 10, 4.6), taper([(13, -8), (14, -26), (12, -44)], 8.5, 4.6), taper([(22, -6), (36, -13), (32, -27)], 8.5, 4.2)])
body = smooth(body, 1.3); o.puff(body, 2, 13, GOLD2, GOLD, 1.3)
def horn(dx, dy): return taper([(13 + dx + 17.5 * math.cos(math.radians(a)) * (1 + max(0, a - 120) / 420), 36 + dy + 17 * math.sin(math.radians(a))) for a in range(2, 200, 11)], 6.6, 1.8)
o.puff(horn(-3.4, 1.6), 6, 11.5, "#8a5a0c", "#d99a26", 0.8); o.puff(horn(0, 0), 8, 15, GOLD2, "#ffdf8a", 0.8)
for a in range(14, 168, 17): r_ = math.radians(a); o.add(line([(13 + 13.4 * math.cos(r_), 36 + 12.9 * math.sin(r_)), (13 + 21.6 * math.cos(r_), 36 + 21.1 * math.sin(r_))], 1.1, "flat").intersection(horn(0, 0).buffer(-0.5)), 15, 15.7, GOLD2, 0.8)
for x_ in (-31, -15, 12): o.add(rect(x_ - 2.9, -47, x_ + 2.9, -42.4, 0.8), 3, 13.4, "#6e430c", 0.7)
o.add(smooth(poly((21, 32), (28, 34.5), (26, 29.5), (11, 23), (10, 26.5)), 0.7), 13, 15.5, "#ffdf8a"); o.add(taper([(38.5, 21), (40, 12), (36.5, 3)], 7, 1.4), 9, 12.5, "#ffdf8a")
o.add(circ(34.5, 32, 1.7, 4), 13, 14, "#a80f1c", 0.9); o.add(line([(43, 23.2), (47, 24.4)], 1.0), 13, 13.8, "#a80f1c", 0.9)
def swirl(o, x, y, k, flip=1): o.add(line([(x + flip * k * (1.5 + t * 1.15) * math.cos(t), y + k * (1.5 + t * 1.15) * math.sin(t)) for t in [i * 0.42 for i in range(18)]], 1.9 * k ** 0.5), 13, 14, "#a80f1c", 0.9)
swirl(o, -21, -1, 0.78); swirl(o, -2, 0, 0.78, -1)
for i in range(5): a = TAU * i / 5 + 0.3; o.add(ell(14 + 4.6 * math.cos(a), -1 + 4.6 * math.sin(a), 3.6, 2.4, math.degrees(a), 4), 13, 14.6, RED, 0.95)
o.add(circ(14, -1, 2.2, 4), 14, 15.4, GOLD3, 1)
for x, y, k in ((-46, -25, 0.9), (44, -36, 0.9), (-36, 40, 0.9)): o.add(unary_union([circ(x + k * dx, y + k * dy, k * r, 4) for dx, dy, r in ((-7, 0, 4.4), (0, 2.6, 5.6), (7, 0, 4.4))] + [rect(x - 9 * k, y - 4.4 * k, x + 9 * k, y)]), 2, 5, "#f0a62c", 0.85)

# ---------- 3. The busiest bar ----------
o = O["disco"] = Obj("stack", "A mirror ball that floats over the house (real metres, middle 34 m up). Groups 1-3 blink = it seems to turn")
rnd = random.Random(5); R = 7.0; lev = 8; sec = 16; TINT = ["#ffffff", "#c9d6f2", "#8fa1cc", "#eaf1ff", "#ffc4ea", "#a9e6ff", "#c9d6f2", "#7f90bd"]
for L in range(lev):
    z0, z1 = -R + 2 * R * L / lev, -R + 2 * R * (L + 1) / lev; r = math.sqrt(max(0.1, R * R - min(abs(z0), abs(z1)) ** 2)) if L != lev - 1 else R * 0.44; inner = 0 if L == lev - 1 else max(0.0, math.sqrt(max(0.0, R * R - z1 * z1)) - 1.3)
    n = sec if r > 4 else 8
    for k in range(n):
        a0, a1 = TAU * k / n + 0.03, TAU * (k + 1) / n - 0.03; p = [(r * math.cos(a0), r * math.sin(a0)), (r * math.cos(a1), r * math.sin(a1))] + ([(inner * math.cos(a1), inner * math.sin(a1)), (inner * math.cos(a0), inner * math.sin(a0))] if inner > 0.5 else [(0, 0)])
        o.add(Polygon(p).buffer(0), 34 + z0, 34 + z1, TINT[rnd.randrange(8)], 0.95, 1 + (k + L) % 3)
o.add(ngon(0, 0, 1.0, 8), 41, 43, GOLD, 0.95); COLS = ["#ff5fae", "#4fc3ff", "#ffd257", "#8d7bff"]
for k in range(12): a = TAU * k / 12 + 0.2; d_ = (17, 26, 35)[k % 3]; o.add(ell(d_ * math.cos(a), d_ * math.sin(a), 3.4, 2.1, math.degrees(a), 4), 0, 0.25, COLS[k % 4], 0.9, 1 + k % 3)
o = O["mug"] = Obj("lie", "A big glass with foam. OFF in store builds, and never as a prize for drinking (see the report)").coin()
glass = poly((-27, -40), (17, -40), (20, 18), (-30, 18)); glass = smooth(glass, 3); hand = line(arc(19, -10, 19, 17, 82, -82), 8).difference(glass); o.puff(hand, 2, 11, "#8fa6c9", "#e6eefb", 1.4); o.puff(glass, 2, 12, "#9fb4d6", "#eef4ff", 1.2)
beer = glass.buffer(-4.5); o.add(beer, 12, 13, "#f2a21a", 0.95)
for x in (-19, -5, 9): o.add(rect(x - 3.4, -33, x + 3.4, 10, 2).intersection(beer.buffer(-1.5)), 13, 14, "#ffc94a", 1)
foam = unary_union([circ(x, y, r) for x, y, r in ((-27, 21, 9), (-16, 27, 11), (-2, 30, 12), (12, 26, 10.5), (20, 19, 8), (-22, 10, 6.5))] + [rect(-31, 12, 22, 24, 4)]); o.puff(foam, 4, 17.5, "#cfd9ea", "#ffffff", 1.6, 0.6, 1)
for x, y, r, f in ((-12, -24, 1.8, 1), (2, -12, 1.5, 2), (-20, -6, 1.4, 3), (10, -28, 1.7, 2), (-3, -30, 1.3, 3)): o.add(circ(x, y, r, 3), 14, 15, "#fff6d8", 1, f)

# ---------- 4. Semla, heart ----------
o = O["semla"] = Obj("lie", "The cream bun of Shrove Tuesday (9 February 2027)").coin(plate="#3b1740")
bun = unary_union([ell(0, -24, 42, 17, 0, 10).intersection(box(-60, -60, 60, -10)), ell(0, -14, 41, 9, 0, 8)]); bun = bun.intersection(box(-60, -38, 60, 0)); bun = smooth(bun, 3); o.puff(bun, 2, 12, "#7d4518", "#c8853c", 1.8); o.add(line(arc(0, -4, 33, 22, 215, 325, 12), 3.4).intersection(bun.buffer(-3)), 12, 12.8, "#e3ad66", 0.95)
o.add(ell(0, -9, 36, 6.5), 8, 13.4, "#d9b27a")
cream = unary_union([circ(x, y, r) for x, y, r in ((-31, -4, 8.5), (-20, -7, 9), (-7, -8, 9.5), (7, -8, 9.5), (20, -7, 9), (31, -4, 8.5), (-25, 6, 9.5), (-12, 11, 10), (12, 11, 10), (25, 6, 9.5), (0, 13, 10))] + [rect(-30, -6, 30, 12, 4)]); o.puff(cream, 6, 16.5, "#d8c6a6", "#fffaf0", 1.6, 0.65, 1)
for x, y in ((-26, -3), (-13, -6), (0, -6), (13, -6), (26, -3), (-19, 6), (-6, 7), (7, 7), (20, 6)): o.add(line(arc(x, y + 1, 5, 6, 200, 320, 6), 1.3), 16.5, 17.1, "#e6d5b6", 0.95)
lid = A.translate(A.rotate(smooth(Polygon(arc(0, 0, 27, 21, 0, 180, 24) + arc(0, 0, 27, 4, 180, 360, 12)).buffer(0), 2.4), -7, origin=(0, 0)), 1, 18); o.puff(lid, 12, 22, "#8a4f1e", "#d08f45", 1.7)
sug = smooth(lid.buffer(-2.6).intersection(unary_union([ell(3, 35, 22, 12, -7), circ(-13, 27, 5.5), circ(-2, 25, 5), circ(10, 25, 6), circ(19, 24, 4)])), 0.8); o.add(sug, 22, 23.2, "#ffffff", 1)
for x, y in ((-18, 21.5), (-7, 20), (4, 18.8), (15, 17.8)): o.add(ngon(x, y, 1.1, 6), 22, 22.9, "#ffffff", 1)
def hpts(k, n=44): return [(k * 16 * math.sin(TAU * i / n) ** 3, k * (13 * math.cos(TAU * i / n) - 5 * math.cos(2 * TAU * i / n) - 2 * math.cos(3 * TAU * i / n) - math.cos(4 * TAU * i / n) + 2.4)) for i in range(n)]
o = O["heart"] = Obj("lie", "A foil balloon heart, no plate"); H = Polygon(hpts(3.1)).buffer(0).buffer(-3, quad_segs=6).buffer(4.5, quad_segs=6)
o.add(H.buffer(3.2, quad_segs=6), 0, 1.6, "#ffeaf1", 0.95, fg=34); o.add(H, 1.4, 12, "#a10f45", 0.55, fw=9); o.add(H.buffer(-2.2), 12, 15, "#ff3b78", 0.9); o.add(H.buffer(-5.5), 15, 17, "#ff5c90", 0.95)
o.add(line(arc(-21, 16, 17, 17, 100, 172, 10), 4.6).intersection(H.buffer(-6)), 17, 18, "#ffe0ea", 1, 1); o.add(circ(-38, 3, 2.3, 4), 17, 18, "#ffe0ea", 1, 1)

# ---------- 5. The rest of the year ----------
o = O["easter"] = Obj("lie", "Swedish Easter twigs with coloured feathers in an egg vase").coin(plate="#16351f")
FE = ["#ffd21f", "#ff5fa2", "#35c3f0", "#8be04e", "#ff8b2b", "#b07bff", "#ffd21f", "#ff5fa2", "#35c3f0"]
for i, (a, L) in enumerate(((148, 46), (128, 54), (109, 50), (91, 58), (73, 51), (53, 55), (33, 46), (118, 36), (64, 37))):
    r_ = math.radians(a); tip = (L * math.cos(r_), -20 + L * math.sin(r_)); o.add(line([(0, -22), (tip[0] * 0.45, -20 + (tip[1] + 20) * 0.6), tip], 1.5), 2, 5, "#a8764a", 0.8)
    f_ = Polygon([(0, -10), (4.2, -5), (6.2, 1), (5, 8), (0, 14), (-5, 8), (-6.2, 1), (-4.2, -5)]); f_ = A.translate(A.rotate(f_, a - 90 + (12 if i % 2 else -12), origin=(0, 0)), *tip); hi = f_.intersection(A.translate(A.rotate(box(0, -20, 20, 20), a - 90 + (12 if i % 2 else -12), origin=(0, 0)), *tip)); b_ = 5 + (i % 3) * 2.2; o.add(f_, b_, b_ + 3, FE[i], 0.9, fw=3); o.add(hi, b_ + 3, b_ + 3.6, "#ffffff" if i % 3 == 9 else FE[i][:1] + "".join("%02x" % min(255, int(int(FE[i][j:j + 2], 16) * 0.6 + 102)) for j in (1, 3, 5)), 1)
egg = Polygon([(19 * math.cos(t) * (1 - 0.16 * math.sin(t)), -33 + 21 * math.sin(t)) for t in [TAU * i / 32 for i in range(32)]]); o.puff(egg, 6, 16, "#a33a6c", "#ff6fae", 1.4)
zig = [(x, -31 + (3.4 if k % 2 else -3.4)) for k, x in enumerate(range(-24, 25, 6))]; o.add(line(zig, 3.2, "flat").intersection(egg.buffer(-1.4)), 16, 17, "#fff3a8", 1); o.add(rect(-30, -45, 30, -42).intersection(egg.buffer(-1.4)), 16, 17, "#35c3f0"); o.add(rect(-30, -20.5, 30, -17.5).intersection(egg.buffer(-1.4)), 16, 17, "#35c3f0")
o = O["fire"] = Obj("stack", "The Valborg fire: logs + flames in 6 slices (real metres). Groups 1-3 flicker")
for i in range(11):
    a = TAU * i / 11
    for k in range(4): r0, r1 = 6.4 - k * 1.45, 6.4 - (k + 1) * 1.45 - 0.35; c_ = A.rotate(rect(r1, -0.62, r0, 0.62), math.degrees(a), origin=(0, 0)); o.add(c_, k * 1.3, k * 1.3 + 1.9, ("#7a4a22", "#5a3519")[i % 2], 0.45)
for j, (z0, z1, R_, r_, n, c, fx) in enumerate(((0.3, 3.2, 5.2, 3.6, 12, "#ff4a12", 1), (3.2, 6.0, 4.8, 2.8, 10, "#ff7420", 2), (6.0, 8.6, 3.9, 2.1, 9, "#ff9a2c", 3), (8.6, 11.0, 2.9, 1.5, 8, "#ffc043", 1), (11.0, 13.0, 1.9, 1.0, 7, "#ffe07a", 2), (13.0, 14.4, 1.0, 0.5, 6, "#fff6cf", 3))): o.add(star(n, R_, r_, 90 + j * 17), z0, z1, c, 1, fx, fg=16 if j == 0 else 0)
o.parts[0][6] = 0; o.add(ngon(0, 0, 7.6, 14), 0, 0.35, "#ff8a3a", 1, 0, fg=18)
o = O["maypole"] = Obj("lie", "The Swedish midsummer pole with two rings").coin(plate="#ffe3a8")
o.add(circ(0, 0, 61.5, 12).intersection(unary_union([ell(-20, -62, 62, 30), ell(34, -64, 50, 30)])), 2, 3.4, "#3f9a4a", 0.85)
GR, GR2 = "#8be04e", "#1f7f33"
def garland(o, pts, r, b, seed): [o.add(circ(x, y, r * (0.9 + 0.2 * ((i * seed) % 3) / 2), 2), b, b + 3 + (i % 2) * 1.2, (GR2, "#36a544")[i % 2], 0.85) for i, (x, y) in enumerate(pts)]
o.add(rect(-1.7, -56, 1.7, 48), 2, 6, "#b98a4e", 0.9); garland(o, [(0, y) for y in range(-50, 46, 6)], 3.9, 5, 2); garland(o, [(x, 27) for x in range(-32, 33, 6)], 3.6, 5, 1)
for s_ in (-1, 1):
    o.add(line([(s_ * 22, 26), (s_ * 22, 19)], 1.4), 5, 8, "#b98a4e"); garland(o, [(s_ * 22 + 13 * math.cos(TAU * i / 14), 5 + 13 * math.sin(TAU * i / 14)) for i in range(14)], 3.5, 5, 1)
    for i in range(7): a = TAU * i / 7 + 0.2; o.add(circ(s_ * 22 + 13 * math.cos(a), 5 + 13 * math.sin(a), 2.0, 3), 9, 11, ("#ffffff", "#ffd21f", "#6aa8ff")[i % 3], 1, 1 + i % 3)
    o.add(line([(s_ * 32, 24), (s_ * 36, 12), (s_ * 33, 2), (s_ * 37, -9)], 2.8, "flat"), 3, 6, "#ffd21f" if s_ > 0 else "#4f8bff", 0.95)
o.add(star(5, 7.5, 3.2, 90, 0, 51), 6, 11, GOLD, 1)
for i in range(9): a = math.radians(200 + i * 17.5); o.add(circ(55 * math.cos(a), 55 * math.sin(a) + 1, 2.0, 3), 2, 4, ("#ffffff", "#ffd21f", "#ff8fc0")[i % 3], 1)
o = O["moon"] = Obj("lie", "The moon lantern of the crayfish party (August), no plate")
o.add(circ(0, 0, 49, 12), 0, 1.6, "#fff3c4", 1, fg=40); o.add(circ(0, 0, 46.5, 12), 1.6, 9, "#c9a24a", 0.7, fw=7); o.add(circ(0, 0, 44.5, 12), 9, 12, "#f3d983", 0.98); o.add(circ(-6, 4, 37.5, 12), 12, 13.2, "#fff0b0", 1)
for x_ in (-33, -22, 22, 33): q_ = math.sqrt(44 * 44 - x_ * x_) - 2; o.add(line([(x_ * 1.0, -q_), (x_ * 1.13, 0), (x_ * 1.0, q_)], 0.9, "flat").intersection(circ(0, 0, 43.5, 12)), 13.2, 13.7, "#d9b75c", 0.95)
for x_, y_, r_ in ((27, 24, 4.4), (-30, 21, 3.2), (33, -19, 3.4), (-20, -32, 3.0)): o.add(circ(x_, y_, r_, 4), 13.2, 13.8, "#e6c86e", 0.98)
o.add(line([(0, 48), (0, 62)], 1.8), 2, 5, "#e9e4da", 0.95); o.add(rect(-7, 43, 7, 49, 1.5), 9, 14, "#d9483b", 0.95)
for s_ in (-1, 1): o.add(ell(s_ * 15, 12, 5.2, 7, 0, 5), 13.2, 15.5, "#6b2a10", 0.9); o.add(circ(s_ * 15 + 1.6, 14.4, 1.7, 3), 15.5, 16.2, "#ffffff", 1); o.add(circ(s_ * 26, -7, 6.4, 5), 13.2, 14.2, "#ff9d7a", 0.98); o.add(line(arc(s_ * 15, 19, 8, 6, 40, 140, 6), 2.4), 13.2, 14.6, "#6b2a10", 0.9)
o.add(Polygon(arc(0, -9, 20, 17, 180, 360, 16)).buffer(0).difference(ell(0, -8, 20, 6)), 13.2, 15, "#6b2a10", 0.9); o.add(ell(0, -1, 4.6, 6, 0, 5), 13.2, 17, "#e9b85a", 0.95)
o = O["pumpkin"] = Obj("lie", "Halloween pumpkin, no plate"); lob = [(-27, 21, 30), (27, 21, 30), (-15, 22, 34), (15, 22, 34), (0, 20, 36)]
all_ = unary_union([ell(x, -6, rx, ry, 0, 8) for x, rx, ry in lob]); o.add(all_.buffer(3.0), 0, 1.6, "#ffefd2", 0.95, fg=34)
for i, (x, rx, ry) in enumerate(lob): h_ = 9 + (i // 2) * 2.2; o.add(ell(x, -6, rx, ry, 0, 8), 1.4, h_, "#c2560c", 0.55, fw=7); o.add(ell(x, -6, rx - 1.8, ry - 1.8, 0, 8), h_, h_ + 1.5, ("#f07c1c", "#f07c1c", "#f98e2b", "#f98e2b", "#ffa03e")[i], 0.9)
o.puff(smooth(poly((-5, 27), (6, 27), (5, 36), (13, 45), (7, 48), (-3, 39)), 1), 8, 18, "#2f5a22", "#62a83f", 1); G_ = "#ffe26a"
for s_ in (-1, 1): o.add(smooth(poly((s_ * 8, 0), (s_ * 25, 0), (s_ * 15, 15)), 0.8), 13, 16.5, G_, 1, 1)
o.add(poly((-3.6, -7), (3.6, -7), (0, 0)), 13, 16.5, G_, 1, 1); mo = Polygon([(-29, -11), (-19, -16), (-15, -11.5), (-10, -18), (-4, -13), (2, -18.5), (7, -13), (12, -17.5), (17, -11.5), (21, -15.5), (29, -11), (22, -24), (12, -29), (6, -24.5), (0, -30.5), (-7, -25), (-13, -28.5), (-22, -24)]).buffer(0); o.add(mo, 13, 16.5, G_, 1, 1)
o = O["adventstar"] = Obj("lie", "The Swedish paper star in the window (Advent), no plate"); o.add(star(7, 60, 27, 90).buffer(2.6), 0, 1.6, "#fff0d2", 1, fg=40); halves(o, 0, 0, 7, 57, 26, 90, 1.4, 12, "#ffb04a", "#f0662a", 0, 1)
for i in range(7):
    a = math.radians(90 + 360 * i / 7)
    for d_, q in ((27, 2.6), (35, 2.1), (42, 1.5)): o.add(circ(d_ * math.cos(a), d_ * math.sin(a), q, 3), 12, 13, "#fff6d2", 1, 1 + i % 3)
o.add(star(14, 20, 13, 90), 12, 14.5, "#ffd98a", 1); o.add(circ(0, 0, 9, 5), 14.5, 16, "#fffbe8", 1)
o = O["lucia"] = Obj("stack", "The Lucia crown, seen from above it is a green ring with seven lights (100 units wide: use it big)")
for i in range(28): a = TAU * i / 28; o.add(circ(40 * math.cos(a), 40 * math.sin(a), 7.2 + (i % 2) * 1.2, 3), 0, 9 + (i % 3) * 2.2, ("#2f9a3c", "#1f7a33", "#45b34d")[i % 3], 0.75, fg=20 if i % 4 == 0 else 0)
for i in range(14): a = TAU * (i + 0.5) / 14; o.add(circ(46.5 * math.cos(a), 46.5 * math.sin(a), 2.1, 3), 0, 13.5, RED, 0.95)
for i in range(7): a = TAU * i / 7 + TAU / 4; x, y = 40 * math.cos(a), 40 * math.sin(a); o.add(circ(x, y, 5.6, 3), 12, 15, GOLD, 0.95); o.add(circ(x, y, 3.9, 4), 12, 40, "#fffaf0", 0.9); o.add(star(6, 5.4, 3.4, 90 + i * 9, x, y), 40, 45, "#ff9a2e", 1, 1 + i % 3); o.add(circ(x, y, 3.0, 3), 45, 50, "#ffd768", 1); o.add(circ(x, y, 1.5, 2), 50, 54, "#fffbe6", 1)
o = O["trophy"] = Obj("lie", "The cup: the winner of a group game or of an event").coin()
for s_ in (-1, 1): o.puff(line(arc(s_ * 23, 20, 15, 13, 90 if s_ > 0 else 90, -100 if s_ > 0 else 280, 16), 6), 2, 10, GOLD2, GOLD, 1.3)
cup = smooth(Polygon([(-27, 38), (27, 38)] + [(25.5 - 21 * (t / 10) ** 2.1, 34 - 4.1 * t) for t in range(1, 11)] + [(-25.5 + 21 * (t / 10) ** 2.1, 34 - 4.1 * t) for t in range(10, 0, -1)]).buffer(0), 1.2); o.puff(cup, 2, 15, GOLD2, GOLD, 1.8); o.puff(rect(-31, 33, 31, 40.5, 3), 6, 17.5, GOLD2, GOLD3, 1.2); o.puff(rect(-4.4, -25, 4.4, -4, 1), 2, 11, GOLD2, GOLD, 1.1); o.add(circ(0, -14, 6.4, 4), 8, 14, "#ffdf8a"); o.puff(poly((-15, -32), (15, -32), (9, -23), (-9, -23)), 2, 12, GOLD2, GOLD, 1.2); o.puff(rect(-22, -46, 22, -32, 2), 2, 14, "#232a4d", "#47528a", 1.4); o.add(rect(-12, -42, 12, -36, 1), 14, 15, GOLD3, 1, 1)
o.add(star(5, 11.5, 4.9, 90, 0, 17), 15, 17, "#fff8dc", 1, 2); o.add(line([(-19, 29), (-16.5, 14), (-10, 3)], 3.2), 15, 16, GOLD3, 1)
def car(o, parts): [o.add(*p) for p in parts]
o = O["taxi"] = Obj("stack", "Drives towards +x (east = 0 degrees). Real metres x 1; use scale 2-3. Fat shape: shorter and wider than a real car"); Y = "#ffc21f"
car(o, [(rect(-4.9, -2.5, 4.9, 2.5, 1.1), 0, 0.2, "#0a0f22", 0.9), (rect(-4.5, -2.15, 4.5, 2.15, 1.0), 0.9, 2.5, Y, 0.7), (rect(-4.3, -1.95, 4.3, 1.95, 0.9), 2.5, 2.8, "#ffd45a", 0.9), (rect(-2.7, -1.75, 2.0, 1.75, 0.6), 2.8, 4.0, "#1c2b52", 0.8), (rect(-2.1, -1.55, 1.15, 1.55, 0.5), 4.0, 4.4, Y, 0.9), (rect(-1.0, -0.95, 0.2, 0.95, 0.25), 4.4, 5.4, "#fff6c9", 1, 1)])
for x in (-2.8, 2.7):
    for s_ in (-1, 1): o.add(rect(x - 0.95, s_ * 2.05 - 0.28, x + 0.95, s_ * 2.05 + 0.28, 0.2), 0, 1.9, "#10131f", 0.6)
for s_ in (-1, 1):
    o.add(ell(4.35, s_ * 1.35, 0.35, 0.5, 0, 3), 1.5, 2.9, "#fffbe0", 1); o.add(ell(-4.4, s_ * 1.4, 0.3, 0.5, 0, 3), 1.5, 2.9, "#ff3a2e", 1); o.add(poly((4.7, s_ * 0.8), (4.7, s_ * 1.9), (11, s_ * 3.2), (11, s_ * 0.2)), 0, 0.15, "#ffe9a6", 0.55)
    for i in range(6): o.add(rect(-3.6 + i * 1.2, s_ * 2.0 - 0.14, -3.0 + i * 1.2, s_ * 2.0 + 0.14), 2.5, 2.95, "#10131f", 0.8)
o = O["bus"] = Obj("stack", "Drives towards +x. Real metres x 1; use scale 2-3")
car(o, [(rect(-8.0, -2.9, 8.0, 2.9, 1.1), 0, 0.2, "#0a0f22", 0.9), (rect(-7.6, -2.45, 7.6, 2.45, 0.8), 0.8, 2.4, "#2f7de0", 0.7), (rect(-7.5, -2.35, 7.5, 2.35, 0.8), 2.4, 4.2, "#ffe3a1", 0.95), (rect(-7.6, -2.45, 7.6, 2.45, 0.8), 4.2, 5.0, "#dfe9fb", 0.9), (rect(-7.0, -1.9, 7.0, 1.9, 0.5), 5.0, 5.2, "#f8fbff", 0.95), (rect(-7.0, -0.55, 7.0, 0.55), 5.2, 5.35, "#2f7de0", 0.95), (rect(-4.6, -1.2, -1.2, 1.2, 0.4), 5.35, 6.0, "#9fb0d0", 0.8), (poly((3.2, -1.3), (5.9, 0), (3.2, 1.3)), 5.35, 5.6, "#2f7de0", 0.95), (rect(7.35, -1.7, 7.8, 1.7), 3.6, 5.4, "#ffb52e", 1, 1)])
for x in (-4.6, 4.5):
    for s_ in (-1, 1): o.add(rect(x - 1.0, s_ * 2.35 - 0.25, x + 1.0, s_ * 2.35 + 0.25, 0.2), 0, 1.9, "#10131f", 0.6)
for s_ in (-1, 1): o.add(ell(7.5, s_ * 1.7, 0.35, 0.5, 0, 3), 1.2, 2.6, "#fffbe0", 1); o.add(ell(-7.55, s_ * 1.8, 0.3, 0.45, 0, 3), 1.2, 2.6, "#ff3a2e", 1); o.add(poly((7.8, s_ * 1.0), (7.8, s_ * 2.3), (14.5, s_ * 3.6), (14.5, s_ * 0.3)), 0, 0.15, "#ffe9a6", 0.55)

# ---------- the golden Dala horse: our own outline from docs/js/golden.js, as a coin that can float over the bar of the week ----------
def svg(path, k, ox, oy, n=7):   # M, L, Q, Z with absolute numbers -> polygon (y turned up)
    import re
    t = re.findall(r"[MLQHZ]|-?[0-9.]+", path); out, i, cmd = [], 0, ""
    def num():
        nonlocal i
        i += 1; return float(t[i - 1])
    while i < len(t):
        if t[i].isalpha(): cmd = t[i]; i += 1
        if cmd == "Z": break
        if cmd in "ML": out.append((num(), num())); cmd = "L" if cmd == "M" else cmd
        elif cmd == "H": out.append((num(), out[-1][1]))
        elif cmd == "Q": a, c, e = out[-1], (num(), num()), (num(), num()); out += [((1 - u) ** 2 * a[0] + 2 * u * (1 - u) * c[0] + u * u * e[0], (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * c[1] + u * u * e[1]) for u in [(j + 1) / n for j in range(n)]]
    return Polygon([((x - ox) * k, (oy - y) * k) for x, y in out]).buffer(0)
o = O["dala"] = Obj("lie", "The golden Dala horse of the week, as a coin").coin(plate="#7d1020")
K_ = 1.06; HB = svg("M20 30Q20 22 30 22L62 22 66 8Q68 2 74 4L85 10Q89 12 86 17L80 18 76 30Q78 40 72 44L70 72 61 72 61 47 37 47 35 72 26 72 26 44Q17 40 20 30Z", K_, 50, 38); TA = svg("M21 28Q7 28 9 48Q13 38 21 36Z", K_, 50, 38); SA = svg("M34 23H58Q60 34 46 35Q33 34 34 23Z", K_, 50, 38)
o.puff(smooth(TA, 0.4), 2, 11, GOLD2, GOLD, 0.9); o.puff(smooth(HB, 0.8), 2, 14, GOLD2, GOLD, 1.5); o.add(SA.intersection(HB.buffer(-1.6)), 14, 15.4, "#c8102e", 0.95); o.add(line([((x - 50) * K_, (38 - y) * K_) for x, y in ((36, 26), (40, 29.6), (46, 31), (52, 29.6), (56, 26))], 1.9), 15.4, 16.2, "#fffbe0", 1, 1)
o.add(line([((x - 50) * K_, (38 - y) * K_) for x, y in ((64, 21), (67.5, 10), (70, 7))], 2.6), 14, 15.4, "#c8102e", 0.95); o.add(line([((x - 50) * K_, (38 - y) * K_) for x, y in ((74.5, 7), (72.5, 15), (77, 17.5))], 1.6), 14, 15.2, "#c8102e", 0.95); o.add(circ((77 - 50) * K_, (38 - 9.4) * K_, 1.8, 4), 14, 15.4, "#3b2a00", 0.9)
for x, y, r_ in ((46, 40.5, 4.2), (34, 38.5, 3.0), (60, 38.5, 3.0)):
    for i in range(6): a = TAU * i / 6; o.add(circ((x - 50) * K_ + r_ * 0.95 * math.cos(a), (38 - y) * K_ + r_ * 0.95 * math.sin(a), r_ * 0.42, 3), 14, 15.1, ("#fffbe0", "#3f86f0")[i % 2], 1)
    o.add(circ((x - 50) * K_, (38 - y) * K_, r_ * 0.4, 3), 14, 15.6, "#c8102e", 1)
for x in (30.5, 65.5): o.add(rect((x - 50 - 4.0) * K_, (38 - 72) * K_, (x - 50 + 4.0) * K_, (38 - 67) * K_, 0.6).intersection(HB.buffer(-0.6)), 14, 15, "#c8102e", 0.95)
for x, y, k in ((-44, -36, 0.9), (44, -36, 0.9)): o.add(star(6, 5 * k, 2.2 * k, 90, x, y), 2, 5, "#ffdf8a", 1, 2)

# ---------- the Christmas tree without a model file (real metres x 1.7 = 18 m, as season/tree.glb) ----------
o = O["tree"] = Obj("stack", "The Christmas tree as prisms: it can replace season/tree.glb (118 KB) and the drawn tree"); o.add(ngon(0, 0, 4.9, 14), 0, 0.3, "#dfe9ff", 0.7, fg=6); o.add(ngon(0, 0, 0.5, 8), 0, 1.6, "#5a3519", 0.5)
for t_, (z, r) in enumerate(((1.2, 3.9), (2.9, 3.3), (4.5, 2.65), (6.0, 2.0), (7.4, 1.35))):
    q_ = t_ * 11
    o.add(star(11, r, r * 0.74, 90 + q_), z, z + 0.55, "#14512a", 0.55); o.add(star(11, r * 0.86, r * 0.62, 90 + q_), z + 0.55, z + 1.1, "#1f7a3c", 0.65); o.add(star(11, r * 0.64, r * 0.46, 90 + q_), z + 1.1, z + 1.7, "#2c9a4c", 0.7)
    for i in range(7 if t_ < 2 else 6 if t_ < 4 else 4): a = TAU * i / (7 if t_ < 2 else 6 if t_ < 4 else 4) + t_ * 0.5; o.add(ngon(r * 0.82 * math.cos(a), r * 0.82 * math.sin(a), 0.24, 6), z + 0.3, z + 0.95, ("#ffe9a6", "#ff5a4a", "#6fc3ff")[(i + t_) % 3], 1, 1 + (i + t_) % 3)
    for i in range(5): a = TAU * i / 5 + t_ * 0.9; o.add(ell(r * 0.7 * math.cos(a), r * 0.7 * math.sin(a), 0.5, 0.26, math.degrees(a) + 90, 3), z + 0.55, z + 0.72, "#f4f8ff", 0.9)
o.add(ngon(0, 0, 0.5, 8), 8.6, 9.5, "#2c9a4c", 0.7); o.add(star(5, 1.25, 0.52), 9.5, 9.9, "#ffcf3f", 1, 1); o.add(star(5, 0.75, 0.32), 9.9, 10.6, "#fff3bd", 1)

# ---------- export ----------
def rings(g, tol, nd):
    out = []
    for p in (g.geoms if hasattr(g, "geoms") else [g]):
        if p.geom_type != "Polygon" or p.area < tol * tol * 4: continue
        p = p.simplify(tol); p = p if p.is_valid else p.buffer(0)
        for q in (p.geoms if hasattr(p, "geoms") else [p]):
            def ccw(r, want):
                c = [[round(x, nd), round(y, nd)] for x, y in list(r.coords)[:-1]]; c = [v for i, v in enumerate(c) if v != c[i - 1]]; a = sum(c[i][0] * c[(i + 1) % len(c)][1] - c[(i + 1) % len(c)][0] * c[i][1] for i in range(len(c))); return c if (a > 0) == want else c[::-1]
            if q.is_empty: continue
            out.append([ccw(q.exterior, True)] + [ccw(i, False) for i in q.interiors])
    return out
def export():
    D = {}
    for n, o in O.items():
        t, nd = (0.16, 1) if o.kind == "lie" or n == "lucia" else (0.03, 2); ps = []
        for g, b, h, c, e, fx, fg, fw in o.parts:
            for r in rings(g, t, nd):
                p = {"r": r, "b": round(b, 2), "h": round(h, 2), "c": c, "e": e}
                if fx: p["x"] = fx
                if fg: p["fg"] = fg
                if fw: p["fw"] = fw
                ps.append(p)
        xs = [q[0] for p in ps for q in p["r"][0]]; ys = [q[1] for p in ps for q in p["r"][0]]; D[n] = {"kind": o.kind, "note": o.note, "box": [round(max(map(abs, xs)) * 2, 1), round(max(map(abs, ys)) * 2, 1)], "parts": ps}
    return D
if __name__ == "__main__":
    D = export(); bad = 0
    print("%-11s %5s %6s %6s %6s  %s" % ("object", "parts", "points", "tris", "KB", "box"))
    for n, d in D.items():
        pts = sum(len(r) for p in d["parts"] for r in p["r"]); tr = sum(2 * sum(len(r) for r in p["r"]) + sum(len(r) for r in p["r"]) + 2 * (len(p["r"]) - 1) - 2 for p in d["parts"])
        for p in d["parts"]:
            P = Polygon(p["r"][0], p["r"][1:])
            if not P.is_valid or P.area <= 0 or p["b"] >= p["h"]: bad += 1; print("  BAD", n, p["c"], p["b"], p["h"], P.is_valid, round(P.area, 2))
        print("%-11s %5d %6d %6d %6.1f  %s" % (n, len(d["parts"]), pts, tr, len(json.dumps(d, separators=(",", ":"))) / 1024, d["box"]))
    print("bad parts:", bad); out = sys.argv[1] if len(sys.argv) > 1 else "docs/season/obj"; os.makedirs(out, exist_ok=True)
    for n, d in D.items():
        if os.path.exists(os.path.join(out, n + ".json")) or "--all" in sys.argv: open(os.path.join(out, n + ".json"), "w").write(json.dumps(d, separators=(",", ":"), ensure_ascii=False))
    sys.exit(1 if bad else 0)
