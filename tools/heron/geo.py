"""Геометрия: гладкие тела через поле расстояний (numpy) и перья как отдельные сетки"""
import numpy as np
from scipy.interpolate import PchipInterpolator, CubicSpline
from skimage import measure

def spline(P, n):
    P = np.asarray(P, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :3], axis=0), axis=1))]; t = np.linspace(0, d[-1], n)
    xyz = CubicSpline(d, P[:, :3], bc_type='natural')(t); rest = PchipInterpolator(d, P[:, 3:])(t); return np.c_[xyz, rest]

class Grid:
    def __init__(s, lo, hi, h):
        s.lo = np.array(lo, float); s.h = h; s.n = np.ceil((np.array(hi) - s.lo) / h).astype(int) + 1
        s.ax = [s.lo[k] + h * np.arange(s.n[k]) for k in range(3)]
    def full(s, v=9.): return np.full(s.n, v, np.float32)
    def box(s, lo, hi):
        a = np.clip(np.floor((np.asarray(lo) - s.lo) / s.h).astype(int), 0, s.n); b = np.clip(np.ceil((np.asarray(hi) - s.lo) / s.h).astype(int) + 1, 0, s.n)
        return tuple(slice(a[k], b[k]) for k in range(3))
    def pts(s, sl): return np.meshgrid(*[s.ax[k][sl[k]].astype(np.float32) for k in range(3)], indexing='ij', sparse=True)

def chain(G, P, n=70, m=.55, out=None):
    """P: x,y,z,a,b. a: полутолщина в плоскости xz, b: по глубине y"""
    S = spline(P, n); D = G.full() if out is None else out
    for i in range(len(S) - 1):
        A, B = S[i], S[i + 1]; r = max(A[3], B[3], A[4], B[4]) + m; sl = G.box(np.minimum(A[:3], B[:3]) - r, np.maximum(A[:3], B[:3]) + r)
        if any(q.stop <= q.start for q in sl): continue
        X, Y, Z = G.pts(sl); e = (B - A)[:3]; L = float(e @ e) + 1e-12
        t = np.clip(((X - A[0]) * e[0] + (Y - A[1]) * e[1] + (Z - A[2]) * e[2]) / L, 0, 1).astype(np.float32)
        a = A[3] + t * (B[3] - A[3]); b = A[4] + t * (B[4] - A[4]); dx = X - (A[0] + t * e[0]); dy = (Y - (A[1] + t * e[1])) * (a / np.maximum(b, 1e-4)); dz = Z - (A[2] + t * e[2])
        d = (np.sqrt(dx * dx + dy * dy + dz * dz) - a) * np.minimum(1, b / np.maximum(a, 1e-4)); D[sl] = np.minimum(D[sl], d.astype(np.float32))
    return D

def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)

def mesh(G, D, level=0.):
    v, f, _, _ = measure.marching_cubes(D, level, spacing=(G.h,) * 3); v = v + G.lo; c = v - v.mean(0)
    if (c[f[:, 0]] * np.cross(c[f[:, 1]], c[f[:, 2]])).sum() < 0: f = f[:, ::-1]                # нормали всегда наружу
    return v, f.copy()

def smooth(v, f, it=6, lam=.5, mu=-.53):
    import scipy.sparse as sp
    e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]; e = np.r_[e, e[:, ::-1]]; A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(v),) * 2).tocsr(); A.data[:] = 1
    W = sp.diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A
    for _ in range(it):
        v = v + lam * (W @ v - v); v = v + mu * (W @ v - v)
    return v

def normals(v, f):
    n = np.zeros_like(v); c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3): np.add.at(n, f[:, k], c)
    return n / np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]

def feather(root, d, nrm, L, W, bend=0., lift=0., tip=.9, cam=.16, nu=15, nt=36, twist=0., thick=.012, curl=0.):
    """Перо: лист с дугой поперёк и стержнем. d: направление, nrm: наружу. bend: прогиб к телу, curl: в сторону"""
    d = np.asarray(d, float); d /= np.linalg.norm(d); nrm = np.asarray(nrm, float); nrm = nrm - d * (nrm @ d); nrm /= np.linalg.norm(nrm); s = np.cross(d, nrm)
    t = np.linspace(0, 1, nt); u = np.linspace(-1, 1, nu); w = W * np.clip(t / .16, 0, 1) ** .55 * np.where(t < tip, 1, np.sqrt(np.clip(1 - ((t - tip) / (1 - tip)) ** 2, 0, 1))) * (1 - .22 * t)
    T, U = np.meshgrid(t, u, indexing='ij'); w = w[:, None]
    ang = lift - bend * T; cx = np.cumsum(np.cos(lift - bend * t)) * L / nt; cz = np.cumsum(np.sin(lift - bend * t)) * L / nt
    off = curl * T ** 2 * L; tw = twist * T
    h = cam * w * (1 - U ** 2) + thick * 1.6 * np.exp(-(U / .09) ** 2) * (1 - .7 * T)
    sx = U * w * np.cos(tw) + off; hz = cz[:, None] + h * np.cos(ang) + U * w * np.sin(tw); lx = cx[:, None] - h * np.sin(ang)
    top = root + lx[..., None] * d + sx[..., None] * s + hz[..., None] * nrm; bot = top - thick * (1 - .6 * np.abs(U))[..., None] * nrm
    V = np.r_[top.reshape(-1, 3), bot.reshape(-1, 3)]; idx = np.arange(nt * nu).reshape(nt, nu); q = lambda a, b, c, e: np.stack([a, b, c, e], -1).reshape(-1, 4)
    o = nt * nu; F = [q(idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]), q(idx[:-1, :-1] + o, idx[1:, :-1] + o, idx[1:, 1:] + o, idx[:-1, 1:] + o)]
    for a, b in ((idx[:, 0], 0), (idx[:, -1], 1), (idx[0], 1), (idx[-1], 0)):
        k = np.stack([a[:-1], a[1:], a[1:] + o, a[:-1] + o], -1); F.append(k if b else k[:, ::-1])
    uv = np.c_[np.tile(U.reshape(-1), 2), np.tile(T.reshape(-1), 2)]; return V, np.concatenate(F), uv

def join(parts):
    V, F, U, n = [], [], [], 0
    for v, f, u in parts: V.append(v); F.append(f + n); U.append(u); n += len(v)
    return np.concatenate(V), np.concatenate(F), np.concatenate(U)
