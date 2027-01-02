# A render (PNG with alpha) → the WebP of the app: cut to what is drawn, 3x size, under 30 KB. Prints the place in button units.
# python3 pack.py in.png out.webp --box x0 y0 w h [--unit 1.06] [--kb 30] [--max-alpha-cut 6]
#   box = the picture box of the render in its units (y down). unit = CSS px for one unit on the phone (the button: 106 px = 100 units)
import argparse, os
import numpy as np
from PIL import Image

a = argparse.ArgumentParser(); a.add_argument("png"); a.add_argument("out"); a.add_argument("--box", nargs=4, type=float, required=True); a.add_argument("--unit", type=float, default=1.06); a.add_argument("--kb", type=float, default=30); a.add_argument("--cut", type=int, default=6); a.add_argument("--q", type=int, default=90)
o = a.parse_args(); im = Image.open(o.png).convert("RGBA"); x0, y0, w, h = o.box; k = im.width / w; A = np.asarray(im)[:, :, 3]
D = A > o.cut; xs = np.where(D.sum(0) > 2)[0]; ys = np.where(D.sum(1) > 2)[0]; m = 2   # single stray points (noise of the shadow) do not count
l, t, r, b = max(0, xs.min() - m), max(0, ys.min() - m), min(im.width, xs.max() + 1 + m), min(im.height, ys.max() + 1 + m)
if l == 0 or t == 0 or r == im.width or b == im.height: print("WARNING: the thing touches the edge of the picture", l, t, r, b, im.size)
c = im.crop((l, t, r, b)); s = 3 * o.unit / k; W, H = round(c.width * s), round(c.height * s)
p = np.asarray(c).astype(np.float32); p[:, :, :3] *= p[:, :, 3:] / 255; p = Image.fromarray(np.clip(p, 0, 255).astype(np.uint8), "RGBA")   # premultiplied: no dark edge after the resize
if (W, H) != c.size:
    q = np.asarray(p.resize((W, H), Image.LANCZOS)).astype(np.float32); al = q[:, :, 3:]; q[:, :, :3] = np.where(al > 0, q[:, :, :3] * 255 / np.maximum(al, 1), 0); c = Image.fromarray(np.clip(q, 0, 255).astype(np.uint8), "RGBA")
q = o.q
while True:
    c.save(o.out, "WEBP", quality=q, alpha_quality=92, method=6); n = os.path.getsize(o.out) / 1024
    if n <= o.kb or q < 55: break
    q -= 4
B = [x0 + l / k, y0 + t / k, (r - l) / k, (b - t) / k]
print("%s %dx%d q%d %.1f KB  box [%s]" % (o.out, W, H, q, n, ", ".join("%.1f" % v for v in B)))
