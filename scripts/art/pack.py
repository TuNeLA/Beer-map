# A render (PNG with alpha) → the WebP of the app: cut to what is drawn, 3x size, under 20 KB (ART-STYLE part 5). Prints the place in button units.
# python3 pack.py in.png out.webp --box x0 y0 w h [--unit 1.06] [--kb 20] [--fade -29 -20]
#   box = the picture box of the render in its units (y down). unit = CSS px for one unit on the phone (the button: 106 px = 100 units)
import argparse, os
import numpy as np
from PIL import Image

a = argparse.ArgumentParser(); a.add_argument("png"); a.add_argument("out"); a.add_argument("--box", nargs=4, type=float, required=True); a.add_argument("--unit", type=float, default=1.06); a.add_argument("--width", type=float, default=0, help="CSS px wide on the phone (in place of --unit)"); a.add_argument("--crop", nargs=4, type=float, help="x0 y0 w h: cut exactly this place (a second picture of the same hat)"); a.add_argument("--fade", nargs=2, type=float, help="y0 y1: a pure shadow gets weaker from y0 down and is gone at y1 (never on the letters)"); a.add_argument("--kb", type=float, default=20); a.add_argument("--cut", type=int, default=6); a.add_argument("--q", type=int, default=84); a.add_argument("--dots", type=float, default=3, help="picture dots for one CSS px"); a.add_argument("--edge", type=float, default=0, help="a pure shadow is gone at the edge of the picture, over this many units"); a.add_argument("--clean", type=int, default=0, help="n: a single hair that stands out of the fur goes away (n = half its room in dots)")
o = a.parse_args(); im = Image.open(o.png).convert("RGBA"); x0, y0, w, h = o.box; k = im.width / w
if o.fade:
    p = np.asarray(im).copy(); y = y0 + np.arange(im.height) / k; f = np.clip((o.fade[1] - y) / (o.fade[1] - o.fade[0]), 0, 1)[:, None]; dark = np.clip((60 - p[:, :, :3].max(2).astype(float)) / 30, 0, 1)   # 1 = only shadow
    p[:, :, 3] = (p[:, :, 3] * (1 - dark * (1 - f))).astype(np.uint8); im = Image.fromarray(p, "RGBA")
if o.clean:
    from scipy import ndimage as nd
    p = np.asarray(im).copy(); al = p[:, :, 3].astype(float); k_ = nd.grey_opening(al, size=(o.clean, o.clean)); keep = nd.binary_dilation(k_ > 10, iterations=int(o.clean * 2.2)); p[:, :, 3] = np.where(keep, al, 0).astype(np.uint8); im = Image.fromarray(p, "RGBA")
A = np.asarray(im)[:, :, 3]
D = A > o.cut; xs = np.where(D.sum(0) > 2)[0]; ys = np.where(D.sum(1) > 2)[0]; m = 2   # single stray points (noise of the shadow) do not count
l, t, r, b = max(0, xs.min() - m), max(0, ys.min() - m), min(im.width, xs.max() + 1 + m), min(im.height, ys.max() + 1 + m)
if o.crop: l, t, r, b = [int(round(v)) for v in ((o.crop[0] - x0) * k, (o.crop[1] - y0) * k, (o.crop[0] + o.crop[2] - x0) * k, (o.crop[1] + o.crop[3] - y0) * k)]
if l == 0 or t == 0 or r == im.width or b == im.height: print("WARNING: the thing touches the edge of the picture", l, t, r, b, im.size)
c = im.crop((l, t, r, b))
if o.edge:   # the soft shadow on the ground ends before the edge of the picture, never with a straight cut
    p = np.asarray(c).copy(); yy, xx = np.mgrid[0:c.height, 0:c.width]; d = np.minimum(np.minimum(xx, c.width - 1 - xx), np.minimum(yy, c.height - 1 - yy)) / (o.edge * k); f = np.clip(d, 0, 1); f = f * f * (3 - 2 * f); dark = np.clip((70 - p[:, :, :3].max(2).astype(float)) / 30, 0, 1); p[:, :, 3] = (p[:, :, 3] * (1 - dark * (1 - f))).astype(np.uint8); c = Image.fromarray(p, "RGBA")
s = o.dots * o.width / c.width if o.width else o.dots * o.unit / k; W, H = round(c.width * s), round(c.height * s)
p = np.asarray(c).astype(np.float32); p[:, :, :3] *= p[:, :, 3:] / 255; p = Image.fromarray(np.clip(p, 0, 255).astype(np.uint8), "RGBA")   # premultiplied: no dark edge after the resize
if (W, H) != c.size:
    q = np.asarray(p.resize((W, H), Image.LANCZOS)).astype(np.float32); al = q[:, :, 3:]; q[:, :, :3] = np.where(al > 0, q[:, :, :3] * 255 / np.maximum(al, 1), 0); c = Image.fromarray(np.clip(q, 0, 255).astype(np.uint8), "RGBA")
q = o.q
while True:
    c.save(o.out, "WEBP", quality=q, alpha_quality=80, method=6); n = os.path.getsize(o.out) / 1024
    if n <= o.kb or q < 55: break
    q -= 4
B = [x0 + l / k, y0 + t / k, (r - l) / k, (b - t) / k]
print("%s %dx%d q%d %.1f KB  box [%s]" % (o.out, W, H, q, n, ", ".join("%.1f" % v for v in B)), " css %.1f x %.1f" % (W / o.dots, H / o.dots))
