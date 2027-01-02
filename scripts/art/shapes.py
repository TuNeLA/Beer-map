# Step 1 (system python with scipy): the cloth of each hat → scripts/art/out/<name>.npy. Step 2 = hats.py (Blender).
# python3 scripts/art/shapes.py OUT name ...
import sys, os, time
import numpy as np
import cloth

def R(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a)
    return {"X": np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), "Y": np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]), "Z": np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])}[axis]

def hat(z0=40.0, r0=None, h=105, r1=3.5, belly=0.15, power=1.0, nu=64, nv=60, tilt=0.0, nod=0.0, lean=0.55, lp=2.0, way=0.0, sm=2, grav=(0.05, -0.06, -0.25), **kw):
    # lp = how late the tip goes over (2 = a fin, 4 = a round dome with a tip that falls)
    # tilt = to the right, nod = to the eye, way = where the tip falls (degrees: 0 = right, 90 = to the eye)
    r0 = r0 or (51.5 ** 2 - z0 ** 2) ** 0.5; C = cloth.hat_cut(h, r0, z0, r1, nu, nv, belly, power); M = R("Y", tilt) @ R("X", -nod)
    u = np.linspace(0, 1, nv)[:, None]; S = C.copy(); w = np.radians(way)
    S[:, :, 0] += np.cos(w) * lean * h * u ** lp; S[:, :, 1] -= np.sin(w) * lean * h * u ** lp; S[:, :, 2] -= 0.25 * abs(lean) * h * u ** (lp + 1)
    g = np.linalg.inv(M) @ np.array(grav); P = cloth.soft(cloth.drop(C, S, grav=tuple(g), **kw), sm)
    return P @ M.T, dict(z0=z0, r0=r0, tilt=tilt, nod=nod)

HATS = {
    "s1": dict(h=112, stand=0.78, stand_k=0.5, bend=0.03, belly=0.18, lean=0.62, z0=39),
    "s2": dict(h=84, stand=0.85, stand_k=0.4, bend=0.25, belly=0.5, lean=0.55, z0=38, puff=0.05, r1=5, sm=4, way=18, grav=(0.07, -0.08, -0.25)),
    "s3": dict(h=82, z0=45.5, r0=24.5, stand=0.75, stand_k=0.5, bend=0.05, belly=0.2, lean=0.6, tilt=34, nv=52, nu=56),
    "s4": dict(h=82, stand=1.3, stand_k=0.7, bend=0.25, belly=0.05, lean=0.20, z0=39.5, r1=1.5, tip_w=1.2, sm=2, tilt=-3, noise=0.9),
    "s5": dict(h=98, stand=0.85, stand_k=0.45, bend=0.3, belly=0.35, lean=0.55, z0=39, puff=0.03, sm=5),
    "s6": dict(h=92, stand=1.0, stand_k=0.5, bend=0.1, belly=0.45, lean=0.6, z0=39, puff=0.09, sm=2),
    "s7": dict(h=92, stand=0.9, stand_k=0.5, bend=0.6, belly=0.35, lean=0.6, z0=38.5, puff=0.04, r1=6, sm=14),
    "s8": dict(h=100, stand=0.62, stand_k=0.5, bend=0.06, belly=0.25, lean=0.65, way=52, z0=40, grav=(0.06, -0.10, -0.24)),
    "s9": dict(h=150, stand=0.42, stand_k=0.35, bend=0.10, belly=0.10, power=1.0, lean=0.62, z0=39.5, nv=84, r1=4, grav=(0.09, -0.03, -0.24), steps=200, puff=0.02),
    "s10": dict(h=104, stand=0.72, stand_k=0.5, bend=0.02, belly=0.3, lean=0.62, z0=39, tilt=8, grav=(0.05, -0.08, -0.26)),
}
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for n in sys.argv[2:] or HATS:
        t = time.time(); P, m = hat(**HATS[n]); np.savez(out + "/" + n + ".npz", P=P, **m); print(n, round(time.time() - t, 1), "s, tip", P[-1].mean(0).round(1), "top", P[:, :, 2].max().round(1), flush=True)
