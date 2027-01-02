# A small cloth solver (position based, numpy): a bent tube always looks like a horn; a hat folds because its cloth falls.
# The cloth is a ring grid P[v][u] (v = from the band to the tip, u = round). Rest lengths come from the cut of the hat (a cone).
import numpy as np
from scipy.spatial import cKDTree
TAU = np.pi * 2


def hat_cut(h, r0, z0, r1=3.0, nu=64, nv=64, belly=0.10, power=1.0):
    # the sewn cone, standing straight. belly > 0 = a rounder side
    t = np.linspace(0, 1, nv); r = r0 * (1 - t) ** power + r1 * t + belly * r0 * np.sin(np.pi * t) * (1 - t)
    a = np.linspace(0, TAU, nu, endpoint=False); P = np.zeros((nv, nu, 3))
    P[:, :, 0] = r[:, None] * np.cos(a); P[:, :, 1] = r[:, None] * np.sin(a); P[:, :, 2] = z0 + h * t[:, None]
    return P


def drop(rest, start=None, steps=160, iters=10, grav=(0.05, -0.02, -0.30), tip_w=6.0, stand=0.45, stand_k=0.06, bend=0.12, damp=0.965,
         puff=0.0, ball=50.6, thick=1.6, floor=None, seed=1, noise=0.25, pull=None, target=None, selfc=True, settle=30, shear=0.35, arch=0.0, reach=6):
    # arch = thick felt: it bends in a round arch over `reach` rows, not in a sharp fold
    # stand = the part of the height that keeps its form (a firm lower half), stand_k = how firm. puff = a little air inside
    nv, nu, _ = rest.shape; P = (rest if start is None else start).copy(); g = np.random.default_rng(seed); P[2:] += g.normal(size=P[2:].shape) * noise
    Q = P.copy(); w = np.ones((nv, nu)); w[:2] = 0; w[-2:] = 1 / tip_w
    T = (target if target is not None else (rest if start is None else start)).copy()
    k = np.clip(1 - np.linspace(0, 1, nv) / max(stand, 1e-3), 0, 1) ** 0.7 * stand_k
    def L(a, b): return np.linalg.norm(a - b, axis=-1)
    ru = L(rest, np.roll(rest, -1, 1)); rv = L(rest[1:], rest[:-1]); ru2 = L(rest, np.roll(rest, -2, 1)); rv2 = L(rest[2:], rest[:-2])
    d1 = L(rest[1:], np.roll(rest, -1, 1)[:-1]); d2 = L(np.roll(rest, -1, 1)[1:], rest[:-1]); G = np.array(grav)
    idx = np.arange(nv * nu).reshape(nv, nu)
    sets = []
    def add(a, b, r, s):   # split in colours so that no point is moved two times in one go
        a, b, r = a.ravel(), b.ravel(), r.ravel(); sets.append((a, b, r, s))
    for o in (0, 1):
        c = np.arange(o, nu, 2); add(idx[:, c], idx[:, (c + 1) % nu], ru[:, c], 1.0)
        q = np.arange(o, nv - 1, 2); add(idx[q], idx[q + 1], rv[q], 1.0)
        for A_, B_, D_ in ((0, 1, d1), (1, 0, d2)): add(np.roll(idx, -A_, 1)[q + 1], np.roll(idx, -B_, 1)[q], D_[q], shear)
    for o in range(4):
        c = np.arange(o, nu, 4); add(idx[:, c], idx[:, (c + 2) % nu], ru2[:, c], bend)
        q = np.arange(o, nv - 2, 4); add(idx[q], idx[q + 2], rv2[q], bend * 1.4)
    if arch:
        ra = L(rest[reach:], rest[:-reach])
        for o in range(2 * reach):
            q = np.arange(o, nv - reach, 2 * reach)
            if len(q): add(idx[q], idx[q + reach], ra[q], arch)
    wf = w.ravel(); X = P.reshape(-1, 3); Y = Q.reshape(-1, 3); Tf = T.reshape(-1, 3); kf = np.repeat(k, nu)[:, None]; near = None
    for s in range(steps):
        v = (X - Y) * (damp if s < steps - settle else 0.86); Y = X.copy(); X = X + (v + G * (1 if s < steps - settle else 0.9)) * (wf > 0)[:, None]
        if pull is not None and s < pull[1]: X[-2 * nu:] += np.array(pull[0])
        if puff:
            p = X.reshape(nv, nu, 3); n = np.cross(np.roll(p, -1, 1) - np.roll(p, 1, 1), np.gradient(p, axis=0)); n /= np.linalg.norm(n, axis=2)[:, :, None] + 1e-9; X = X + (n * puff).reshape(-1, 3) * (wf > 0)[:, None]
        X = X + (Tf - X) * kf
        if selfc and s % 2 == 0:
            pr = cKDTree(X).query_pairs(thick, output_type="ndarray"); va, ua = pr[:, 0] // nu, pr[:, 0] % nu; vb, ub = pr[:, 1] // nu, pr[:, 1] % nu
            du = np.abs(ua - ub); du = np.minimum(du, nu - du); near = pr[(np.abs(va - vb) > 2) | ((du > 2) & (va < nv - 8))]
        for it in range(iters):
            for a, b, r, st in sets:
                d = X[b] - X[a]; l = np.linalg.norm(d, axis=1) + 1e-9; wa, wb = wf[a], wf[b]; ws = wa + wb; ws[ws == 0] = 1; c = ((l - r) / l / ws * st)[:, None] * d
                X[a] += c * wa[:, None]; X[b] -= c * wb[:, None]
            if near is not None and len(near) and it % 3 == 2:
                a, b = near[:, 0], near[:, 1]; d = X[b] - X[a]; l = np.linalg.norm(d, axis=1) + 1e-9; m = l < thick; a, b, d, l = a[m], b[m], d[m], l[m]
                c = ((l - thick) / l * 0.25)[:, None] * d; np.add.at(X, a, c * (wf[a] > 0)[:, None]); np.add.at(X, b, -c * (wf[b] > 0)[:, None])
            r = np.linalg.norm(X, axis=1); m = (r < ball) & (wf > 0); X[m] *= (ball / r[m])[:, None]
    return X.reshape(nv, nu, 3)


def soft(P, n=2, k=0.5, keep=2):
    # smooth the folds a little (the cloth is thick)
    P = P.copy()
    for _ in range(n):
        q = P.copy(); q[1:-1] = (P[2:] + P[:-2] + np.roll(P, 1, 1)[1:-1] + np.roll(P, -1, 1)[1:-1]) / 4; P[keep:] += (q[keep:] - P[keep:]) * k
    return P


def inside_out(P):
    # the part of each ring that looks inward (0 = a clean tube): at a hard fold the cloth can go through itself, then its fur grows on the wrong side
    n = np.cross(np.roll(P, -1, 1) - np.roll(P, 1, 1), np.gradient(P, axis=0)); c = P.mean(1, keepdims=True); d = P - c; t = np.gradient(c[:, 0], axis=0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9
    d = d - t[:, None] * (d * t[:, None]).sum(2, keepdims=True); s = (n * d).sum(2); q = s < 0 if np.median(s[:len(P) // 3]) > 0 else s > 0
    return q.mean(1)
