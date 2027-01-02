# Step 1 (system python with scipy): the cloth of each hat → scripts/art/out/<name>.npy. Step 2 = hats.py (Blender).
# python3 scripts/art/shapes.py OUT name ...
import sys, os, time
import numpy as np
import cloth

def R(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a)
    return {"X": np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), "Y": np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]), "Z": np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])}[axis]

def bend(C, z0, h, A, u0, u1, way):
    # the cone bent over like a horn: the rings TURN with the line (only pushed sideways, the falling cloth turns inside out)
    nv = C.shape[0]; u = np.linspace(0, 1, nv); q = np.clip((u - u0) / (u1 - u0), 0, 1); ph = np.radians(A) * q * q * (3 - 2 * q); ds = h / (nv - 1); x = np.r_[0, np.cumsum(np.sin((ph[1:] + ph[:-1]) / 2) * ds)]; z = z0 + np.r_[0, np.cumsum(np.cos((ph[1:] + ph[:-1]) / 2) * ds)]; S = np.zeros_like(C)
    for j in range(nv): c, s = np.cos(ph[j]), np.sin(ph[j]); S[j, :, 0] = x[j] + C[j, :, 0] * c; S[j, :, 1] = C[j, :, 1]; S[j, :, 2] = z[j] - C[j, :, 0] * s
    w = np.radians(-way); X, Y = S[:, :, 0].copy(), S[:, :, 1].copy(); k = np.clip(u / max(u0, 0.05), 0, 1)[:, None] * 0 + 1; S[:, :, 0] = X * np.cos(w * k) - Y * np.sin(w * k); S[:, :, 1] = X * np.sin(w * k) + Y * np.cos(w * k); return S


def hat(z0=40.0, r0=None, h=105, r1=3.5, belly=0.15, power=1.0, nu=64, nv=60, tilt=0.0, nod=0.0, lean=0.55, lp=2.0, way=0.0, sm=2, grav=(0.05, -0.06, -0.25), over=None, **kw):
    # lp = how late the tip goes over (2 = a fin, 4 = a round dome with a tip that falls)
    # tilt = to the right, nod = to the eye, way = where the tip falls (degrees: 0 = right, 90 = to the eye)
    r0 = r0 or (51.5 ** 2 - z0 ** 2) ** 0.5; C = cloth.hat_cut(h, r0, z0, r1, nu, nv, belly, power); M = R("Y", tilt) @ R("X", -nod)
    u = np.linspace(0, 1, nv)[:, None]; S = C.copy(); w = np.radians(way)
    S[:, :, 0] += np.cos(w) * lean * h * u ** lp; S[:, :, 1] -= np.sin(w) * lean * h * u ** lp; S[:, :, 2] -= 0.25 * abs(lean) * h * u ** (lp + 1)
    if over: S = bend(C, z0, h, over[0], over[1], over[2], way)   # (degrees, from, to): the better start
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
    # the best three, round 1 (A felt classic, B small and askew, C knitted)
    "A1": dict(h=98, stand=.47, stand_k=.45, bend=.2, arch=.45, belly=.15, power=1.3, lean=1.05, lp=2.2, tilt=10, z0=39.5, puff=.06, grav=(.11, -.06, -.17), way=10),
    "B1": dict(h=78, z0=45, r0=25, stand=.5, stand_k=.5, bend=.2, arch=.45, belly=.2, power=1.25, lean=1.0, lp=2.2, tilt=23, nv=52, nu=58, puff=.05, grav=(.10, -.05, -.17), way=8),
    "C1": dict(h=94, stand=.55, stand_k=.45, bend=.3, arch=.6, belly=.35, power=1.15, lean=1.0, lp=2.2, tilt=9, z0=39, puff=.08, sm=5, grav=(.11, -.06, -.16), way=10),
    # round 2: thick felt that bends in a round arch, the ball hangs free of the "!"
    "A2": dict(h=104, stand=.55, stand_k=.5, bend=.25, arch=.85, reach=10, belly=.2, power=1.25, lean=1.1, lp=2.1, tilt=8, z0=39.5, puff=.08, sm=7, grav=(.12, -.05, -.16), way=8),
    "B2": dict(h=86, z0=43.5, r0=27.4, stand=.5, stand_k=.5, bend=.25, arch=.9, reach=11, belly=.25, power=1.2, lean=1.15, lp=2.0, tilt=16, nv=54, nu=60, puff=.08, sm=7, grav=(.13, -.05, -.15), way=10),
    "C2": dict(h=102, stand=.55, stand_k=.5, bend=.3, arch=.9, reach=10, belly=.3, power=1.2, lean=1.1, lp=2.1, tilt=8, z0=39, puff=.10, sm=8, grav=(.13, -.05, -.16), way=10),
    # FINAL (the judge of 2 January 2027: "one cloth, no line"): the cone is bent first, so the tip lies in front of the dome with a soft dimple
    "santa": dict(h=100, over=(125, .36, .85), stand=.44, stand_k=.55, bend=.25, arch=.9, reach=12, belly=.35, power=1.15, tilt=8, z0=39.5, puff=.12, sm=7, grav=(.15, -.03, -.13), way=6),
}
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for n in sys.argv[2:] or HATS:
        t = time.time(); P, m = hat(**HATS[n]); np.savez(out + "/" + n + ".npz", P=P, **m); print(n, round(time.time() - t, 1), "s, tip", P[-1].mean(0).round(1), "top", P[:, :, 2].max().round(1), flush=True)
