# The painted harness of the Dala horse: our own kurbits pattern, made of brush strokes (commas), in side-view units (x right, z up, 100 = height).
# python3 horsepaint.py out.png [gold|red|engrave] [detail 0..2]   → a picture with alpha, 112 x 106 units, 16 px a unit (needs rsvg-convert)
import math, subprocess, sys
X0, Z0, W, H, K = -5, -3, 112, 106, 16
PAL = {"gold": dict(band="#bf1420", edge="#fff1d2", a="#fff1d2", b="#1f5fb0", c="#2c8a55", d="#ffd45a", ink="#2a1205", mane=["#bf1420", "#fff1d2", "#1f5fb0"], hoof="#bf1420"),
       "red": dict(band="#fff1d2", edge="#1d7a4c", a="#fff1d2", b="#1f5fb0", c="#2f9a5c", d="#ffc62e", ink="#1a0d06", mane=["#fff1d2", "#ffc62e", "#2f9a5c"], hoof="#1a0d06"),
       "engrave": dict(band="#000000", edge="#ffffff", a="#ffffff", b="#ffffff", c="#ffffff", d="#ffffff", ink="#ffffff", mane=["#ffffff"] * 3, hoof="#ffffff")}


def y(z): return 100 - z
def poly(p, c): return '<path d="M' + "L".join("%.2f %.2f" % (a, y(b)) for a, b in p) + 'Z" fill="%s"/>' % c
def dot(x, z, r, c): return '<circle cx="%.2f" cy="%.2f" r="%.2f" fill="%s"/>' % (x, y(z), r, c)


def comma(x, z, ang, L, w, bend, c, n=16):   # one brush stroke: a round head at (x, z), the tail gets thin. bend = degrees it turns on its way
    l, r, a, px, pz = [], [], math.radians(ang), x, z
    for i in range(n + 1):
        t = i / n; q = w * min(1, (t / 0.16 + 0.02)) ** 0.5 * (1 - t) ** 0.85; nx, nz = -math.sin(a), math.cos(a); l.append((px + nx * q, pz + nz * q)); r.append((px - nx * q, pz - nz * q))
        px += math.cos(a) * L / n; pz += math.sin(a) * L / n; a += math.radians(bend) / n
    return poly(l + r[::-1], c)


def spline(p, n=14):
    o = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(0, i - 1)], p[i], p[i + 1], p[min(len(p) - 1, i + 2)]
        for k in range(n): t = k / n; o.append(tuple(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in (0, 1)))
    return o + [p[-1]]
def line(p, w, c, cap="round"): return '<path d="M' + "L".join("%.2f %.2f" % (a, y(b)) for a, b in spline(p)) + '" fill="none" stroke="%s" stroke-width="%.2f" stroke-linecap="%s" stroke-linejoin="round"/>' % (c, w, cap)
def along(p, step, off=0.0):   # even places on a line: (x, z, direction in degrees)
    q = spline(p, 40); o, acc, nxt = [], 0.0, off
    for i in range(1, len(q)):
        d = math.dist(q[i - 1], q[i])
        while acc + d >= nxt: t = (nxt - acc) / d if d else 0; o.append((q[i - 1][0] + (q[i][0] - q[i - 1][0]) * t, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * t, math.degrees(math.atan2(q[i][1] - q[i - 1][1], q[i][0] - q[i - 1][0])))); nxt += step
        acc += d
    return o


def flower(x, z, s, P, big):   # the kurbits rose: round petals of two colours, a heart, leaves to both sides
    o = ""
    for i in range(6): a = 60 * i + 30; o += comma(x + 1.5 * s * math.cos(math.radians(a)), z + 1.5 * s * math.sin(math.radians(a)), a, 4.6 * s, 1.75 * s, 0, P["a"] if i % 2 else P["d"]).replace("", "")
    o += "".join(dot(x + 3.1 * s * math.cos(math.radians(60 * i)), z + 3.1 * s * math.sin(math.radians(60 * i)), 1.25 * s, P["b"]) for i in range(6)); o += dot(x, z, 2.0 * s, P["a"]) + dot(x, z, 1.15 * s, P["b"])
    return o


def rose(x, z, s, P, c="a"):   # the large rose of the bold pattern: five round petals
    o = "".join(dot(x + 3.0 * s * math.sin(math.radians(72 * i)), z + 3.0 * s * math.cos(math.radians(72 * i)), 1.85 * s, P[c]) for i in range(5)); return o + dot(x, z, 1.75 * s, P["d"])


def harness(pal="gold", detail=1):
    P = PAL[pal]; o = ""; bold = detail == 3; big = detail == 2
    if bold: return boldly(P, pal)
    BREAST, RUMP = [(56, 63), (66, 56), (78, 52), (96, 52)], [(31, 61), (20, 60.5), (9, 57.5), (-4, 50)]
    for B in (BREAST, RUMP):
        o += line(B, 6.2 if not big else 5.8, P["edge"], "butt") + line(B, 4.0, P["band"], "butt")
        if detail: o += "".join(dot(x, z, 0.95, P["d"]) for x, z, a in along(B, 4.4, 3.0))
        if big or detail == 1:
            f = 1 if B is BREAST else -1   # the strokes hang under the band, the round end up
            for i, (x, z, a) in enumerate(along(B, 6.6 if big else 8.5, 6.0 if f > 0 else 7.5)): n = math.radians(a - 90 * f); o += comma(x + 4.4 * math.cos(n), z + 4.4 * math.sin(n), a - 112 * f, 6.4 if big else 7.0, 1.45, -38 * f, P["c"] if i % 2 else P["b"])
    o += line([(43, 50), (43, 28)], 8.0, P["edge"], "butt") + line([(43, 50), (43, 28)], 5.2, P["band"], "butt")
    if detail: o += "".join(dot(43, z, 1.05, P["d"]) for z in (43.0, 38.6, 34.2))
    S = [(28, 78), (27.6, 66), (29.5, 54), (36, 46.5), (43.5, 44.5), (51, 46.5), (57, 54), (58.5, 66), (58, 78)]; q = spline(S, 12)   # the saddle: it lies over the back
    o += poly(q, P["edge"]); c = (43.2, 62); o += poly([(c[0] + (a - c[0]) * 0.885, c[1] + (b - c[1]) * 0.90) for a, b in q], P["band"])
    if detail:
        o += flower(43.2, 56.5, 1.12 if not big else 1.0, P, big)
        for k in (-1, 1):
            A = lambda a: a if k > 0 else 180 - a
            o += comma(43.2 + k * 6.2, 57.5, A(38), 9.5, 1.7, k * 42, P["a"]) + comma(43.2 + k * 6.0, 54.2, A(-4), 7.0, 1.4, k * 46, P["c"])
            if big: o += comma(43.2 + k * 3.4, 61.4, A(66), 7.5, 1.3, k * -30, P["b"]) + comma(43.2 + k * 4.2, 50.6, A(-34), 5.0, 1.1, k * 40, P["d"])
            o += dot(43.2 + k * 11.6, 55.0, 0.9, P["d"])
        if big: o += dot(43.2, 64.4, 1.0, P["d"]) + comma(43.2, 65.5, 90, 4.0, 1.1, 0, P["a"])
    # the mane: strokes that fall from the crest
    M = [(62.5, 73.5), (64.8, 80), (68, 87), (72.5, 92.6), (78.5, 96.6)]
    for i, (x, z, a) in enumerate(along(M, 4.2 if detail else 5.6, 1.0)): o += comma(x + 0.6, z + 0.3, a - 78, 10.5 if detail else 11.5, 1.75 if detail else 2.3, -34, P["mane"][i % len(P["mane"])])
    # bridle
    w = 2.2 if detail else 3.0
    o += line([(81.5, 98), (83.6, 88), (87.5, 77), (92.5, 63)], w, P["band"]) + line([(101, 80), (97.6, 74.5), (97.4, 63)], w, P["band"]) + line([(86.3, 80), (92, 75.6), (97.5, 73.5)], w * 0.9, P["band"])
    o += dot(86.5, 79.8, 1.5, P["d"]) + dot(97.5, 73.4, 1.5, P["d"])
    o += dot(92.3, 84.0, 2.5 if detail else 2.9, P["edge"] if pal != "engrave" else "#000000") + dot(92.5, 84.0, 1.7 if detail else 2.0, P["ink"])
    # tail and hooves
    for i, c in enumerate((P["mane"][0], P["mane"][1], P["mane"][0])): o += comma(2.8 - i * 1.0, 56 - i * 3.2, 262 + i * 6, 12 - i * 2, 1.25, -14, c)
    for a, b in ((6, 27.5), (61, 82)): o += '<rect x="%s" y="%s" width="%s" height="8" fill="%s"/><rect x="%s" y="%s" width="%s" height="1.3" fill="%s"/>' % (a - 4, y(5.2), b - a + 8, P["hoof"], a - 4, y(6.6), b - a + 8, P["edge"])
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s %s %s %s" width="%d" height="%d">%s</svg>' % (X0, 100 - Z0 - H, W, H, W * K, H * K, o)


def boldly(P, pal):   # for the small horse on the map (50 px): few strokes, all at least 2 px wide
    o = ""; BREAST, RUMP = [(55, 64), (66, 56.5), (78, 52.5), (97, 52.5)], [(31, 62), (20, 61), (9, 57.5), (-4, 50)]
    for B in (BREAST, RUMP): o += line(B, 8.6, P["edge"], "butt") + line(B, 5.6, P["band"], "butt") + "".join(dot(x, z, 1.45, P["d"]) for x, z, a in along(B, 6.6, 4.5))
    o += line([(43, 50), (43, 27)], 9.6, P["edge"], "butt") + line([(43, 50), (43, 27)], 6.4, P["band"], "butt")
    S = [(26.5, 79), (26, 66), (28, 53), (35, 44.5), (43.5, 42), (52, 44.5), (58.5, 53), (60.5, 66), (60, 79)]; q = spline(S, 12); o += poly(q, P["edge"]); c = (43.2, 62); o += poly([(c[0] + (a - c[0]) * 0.855, c[1] + (b - c[1]) * 0.865) for a, b in q], P["band"])
    o += rose(43.2, 56.0, 1.55, P, "a" if pal == "gold" else "b")   # blue petals on the white saddle of the red horse
    for k in (-1, 1): A = lambda a: a if k > 0 else 180 - a; o += comma(43.2 + k * 8.6, 56.5, A(40), 9.0, 2.1, k * 40, P["c"])
    M = [(61.5, 73), (64.2, 80), (67.6, 87.2), (72.5, 93), (78.5, 96.8)]
    for i, (x, z, a) in enumerate(along(M, 6.3, 1.5)): o += comma(x + 0.4, z + 0.4, a - 78, 13.5, 2.75, -34, P["mane"][i % 3])
    o += line([(81, 98.5), (83.4, 88), (87.3, 77), (92.3, 63)], 3.3, P["band"]) + line([(102, 80.5), (97.8, 74.5), (97.5, 63)], 3.3, P["band"]) + line([(86.4, 79.6), (92, 75.8), (97.6, 74)], 2.9, P["band"]) + dot(86.6, 79.4, 2.1, P["d"]) + dot(97.7, 74.0, 2.0, P["d"])
    o += dot(92.2, 84.6, 3.5, P["edge"]) + dot(92.5, 84.5, 2.5, P["ink"]) + dot(91.6, 85.5, 0.85, "#ffffff")
    for i, c in enumerate((P["mane"][0], P["mane"][1])): o += comma(2.9 - i * 1.4, 56 - i * 4.5, 262 + i * 6, 12.5 - i * 2, 1.7, -14, c)
    for a, b in ((6, 27.5), (61, 82)): o += '<rect x="%s" y="%s" width="%s" height="10" fill="%s"/><rect x="%s" y="%s" width="%s" height="1.9" fill="%s"/>' % (a - 4, y(6.8), b - a + 8, P["hoof"], a - 4, y(8.7), b - a + 8, P["edge"])
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s %s %s %s" width="%d" height="%d">%s</svg>' % (X0, 100 - Z0 - H, W, H, W * K, H * K, o)


if __name__ == "__main__":
    out = sys.argv[1]; s = harness(*(sys.argv[2:3] or ["gold"]), detail=int(sys.argv[3]) if len(sys.argv) > 3 else 1); open(out + ".svg", "w").write(s); subprocess.run(["rsvg-convert", out + ".svg", "-o", out], check=True)
