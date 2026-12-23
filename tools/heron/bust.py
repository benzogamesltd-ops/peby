"""Бюст цапли для знака биржи. x вправо (куда смотрит клюв), z вверх, зритель со стороны -y"""
import numpy as np, sys, time
from geo import *
from scipy.spatial import cKDTree
H = float(sys.argv[1]) if len(sys.argv) > 1 else .025
ICON = 'icon' in sys.argv; R = 9. if ICON else 1.9; t0 = time.time(); rng = np.random.default_rng(7); lerp = lambda a, b, k: a + (b - a) * k
C = np.array([.30, 1.00]); an = np.radians(10); U = np.array([np.cos(an), np.sin(an)]); Vv = np.array([-U[1], U[0]])
hp = lambda s, v=0.: C + U * s + Vv * v; yh = lambda s: -.64 - .10 * max(0, s)
P = lambda s, v, a, b, dy=0.: (hp(s, v)[0], yh(s) + dy, hp(s, v)[1], a, b)
head = [P(-.62, -.10, .22, .22), P(-.34, -.02, .295, .285), P(-.02, .0, .315, .295), P(.32, -.004, .272, .25), P(.62, -.014, .200, .165), P(.86, -.022, .130, .10)]
neck = [P(-.26, -.05, .29, .27), (-.19, -.61, .85, .285, .265), (-.50, -.55, .50, .272, .255), (-.655, -.47, .06, .27, .255), (-.545, -.39, -.38, .295, .275), (-.21, -.30, -.78, .34, .315), (.13, -.14, -1.16, .43, .39), (.22, .06, -1.60, .60, .46), (.0, .28, -2.05, .84, .56), (-.6, .4, -2.45, 1.1, .64), (-1.35, .45, -2.7, 1.25, .7)]
back = [(-.10, .12, -1.72, .52, .40), (-.55, .19, -1.54, .62, .47), (-1.05, .32, -1.50, .66, .52), (-1.6, .46, -1.64, .70, .54), (-2.2, .52, -1.95, .74, .52)] + ([(-3.2, .58, -2.5, .9, .58), (-4.2, .64, -3.2, 1., .6)] if ICON else [])
G = Grid((-4.0, -1.45, -3.7), (2.0, .55, 1.75), H) if ICON else Grid((-2.3, -1.45, -2.25), (2.0, .55, 1.75), H)
body = smin(chain(G, neck, 90), chain(G, back, 40), .32); X, Y, Z = np.meshgrid(*[a.astype(np.float32) for a in G.ax], indexing='ij', sparse=True)
body = np.maximum(body, np.maximum(-3.9 - X, -3.6 - Z) if ICON else np.sqrt(X * X + Z * Z) - (R + .02)); skin = np.maximum(smin(body, chain(G, head, 50), .17), Y - .17)
v, f = mesh(G, skin); v = smooth(v, f, 4); nr = normals(v, f); print('тело', len(v), round(time.time() - t0, 1))

# развёртка: s вдоль оси от клюва к телу, th вокруг (0: горло, -pi/2: сторона зрителя)
ax = [head[k] for k in (5, 4, 3, 2)] + neck[1:]; S = spline(ax, 400); arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(S[:, :3], axis=0), axis=1))]
tan = np.gradient(S[:, :3], axis=0); tan /= np.linalg.norm(tan, axis=1)[:, None]; side = np.array([0, 1., 0]); fr = np.cross(tan, side); fr /= np.linalg.norm(fr, axis=1)[:, None]
i = cKDTree(S[:, :3]).query(v)[1]; rel = v - S[i, :3]; th = np.arctan2(rel[:, 1], (rel * fr[i]).sum(1)); s = arc[i] + (rel * tan[i]).sum(1) * .9
s0 = arc[np.argmin(((S[:, :3] - np.array(neck[1][:3])) ** 2).sum(1))]; sn = s - s0
def dash(c, w, L, ph):
    a = np.abs(th - c - .10 * np.sin(sn * 3)); k = ((sn + ph) / L) % 1; q = np.clip((w * np.sin(np.pi * np.clip(k / .72, 0, 1)) ** .7 - a) / .035, 0, 1); return q
ink = np.zeros(len(v)); on = np.clip((sn - .55) / .2, 0, 1) * np.clip((2.75 - sn) / .4, 0, 1)
for c, w, L, ph in ((-.62, .13, .30, 0), (-.98, .10, .27, .14), (-.25, .12, .33, .2), (.15, .1, .3, .05)): ink = np.maximum(ink, dash(c, w, L, ph) * on)
hx = (v[:, 0] - C[0]) * U[0] + (v[:, 2] - C[1]) * U[1]; hz = (v[:, 0] - C[0]) * Vv[0] + (v[:, 2] - C[1]) * Vv[1]
band = np.array([(.56, .100, .004), (.42, .140, .030), (.26, .172, .046), (.08, .190, .064), (-.14, .178, .090), (-.36, .118, .112), (-.56, .028, .118), (-.70, -.07, .09)]); q = spline(np.c_[band[:, 0], band[:, 1] * 0, band[:, 1], band[:, 2:]], 160)
dd, k = cKDTree(q[:, [0, 2]]).query(np.c_[hx, hz]); ink = np.maximum(ink, np.clip((q[k, 3] - dd) / .02, 0, 1) * (v[:, 2] > .35))
Sb = spline(back, 80); db = cKDTree(Sb[:, :3]).query(v)[0]; dn = cKDTree(S[:, :3]).query(v)[0]; grey = np.clip((dn - db + .10) / .10, 0, 1) * (v[:, 2] < -.55) * np.clip((-.16 - v[:, 0] + .55 * (-1.35 - v[:, 2]) * (v[:, 2] < -1.35)) / .06, 0, 1)
uv = np.c_[th / (2 * np.pi) * 13, s / .30]

def on_skin(x, z, sg=-1):
    d = np.hypot(v[:, 0] - x, v[:, 2] - z) + 9 * (nr[:, 1] * sg < .1); k = np.argsort(d)[:6]; n = nr[k].mean(0); return v[k].mean(0), n / np.linalg.norm(n)
eyes = [on_skin(*hp(.235, .062), sg) for sg in (-1, 1)]
# клюв: клинок, верхняя линия продолжает лоб; золотая уздечка доходит до глаза
Gb = Grid((.55, -1.45, .55), (3.3, -.35, 1.95), min(H, .014))
up = chain(Gb, [P(.36, .012, .050, .262), P(.52, .024, .088, .232), P(.80, .050, .128, .178), P(1.02, .054, .130, .146), P(1.5, .040, .106, .100), P(2.0, .014, .072, .060), P(2.40, -.010, .034, .027), P(2.58, -.022, .008, .008)], 70, .2)
lo = chain(Gb, [P(.50, -.066, .040, .226), P(.80, -.110, .088, .166), P(1.02, -.112, .088, .130), P(1.5, -.094, .070, .082), P(2.0, -.066, .043, .046), P(2.42, -.036, .012, .012)], 60, .2)
vu, fu = mesh(Gb, up); vl, fl = mesh(Gb, lo); vu = smooth(vu, fu, 3); vl = smooth(vl, fl, 3)

# чёрная полоса от глаза к затылку: одно гладкое тело, поверх него ложатся перья и хохолок
Gc = Grid((-.75, -1.1, .55), (.95, -.15, 1.75), min(H, .016)); br = Gc.full(); path = [(.54, .104, .010, .03), (.42, .140, .028, .05), (.26, .172, .042, .055), (.08, .190, .058, .06), (-.14, .178, .080, .065), (-.36, .118, .098, .075), (-.56, .028, .098, .09)]; W_ = lambda q: np.interp(q, [-.62, -.34, -.02, .32, .64, .95], [.22, .285, .295, .25, .19, .145])
for sg in (-1, 1):
    q = []
    for a, b, r_, d_ in path:
        z = b / .335; q.append((hp(a, b)[0], yh(a) + sg * W_(a) * np.sqrt(max(.06, 1 - z * z)) * (.97 if a > -.3 else .93 if a > -.5 else .72), hp(a, b)[1], r_, d_))
    br = chain(Gc, q, 50, .3, br)
vb, fb = mesh(Gc, br); vb = smooth(vb, fb, 4)
nape = np.array([hp(-.54, .05)[0], -.70, hp(-.54, .05)[1]]); crest = []
for L, w, a0, bd, dy, cu in ((1.92, .098, .16, 1.02, -.05, 0), (1.62, .090, -.06, .86, -.10, .035), (1.30, .085, .30, 1.15, .03, -.03), (1.02, .085, -.26, .72, -.12, .03), (.80, .085, .05, .9, .0, -.02), (.58, .08, -.42, .5, -.11, .04), (.5, .08, .38, .9, -.04, .02)):
    d = np.array([-np.cos(a0), 0, np.sin(a0)]); crest.append(feather(nape + np.array([.22, dy, -.01]), d, (np.sin(a0) * .5, -.86, np.cos(a0) * .5), L, w, bend=bd * .12, lift=.05, cam=.34, nu=11, nt=46, thick=.02, curl=cu, tip=.35))
# хохолок свисает дугой вниз
def droop(P_, x0, k):
    V, F, u = P_; q = np.maximum(0, x0 - V[:, 0]); V = V.copy(); V[:, 2] -= k * q ** 2; V[:, 1] -= .02 * q; return V, F, u
crest = [droop(c, nape[0] + .1, k) for c, k in zip(crest, (.30, .34, .33, .40, .42, .5, .45))]

# перья на груди: длинные, тонкие, лежат вдоль шеи
tr = cKDTree(v); plume = []
for j in range(110):
    r = rng.random() ** .8; a = rng.uniform(-1.75, .35); k = np.argmin(np.abs(arc - s0 - (1.72 + r * 1.05))); ray = fr[k] * np.cos(a) + side * np.sin(a); m = tr.query(S[k, :3] + ray * S[k, 3] * .97)[1]; n = nr[m]
    d = tan[k] * .75 + np.array([.16 * np.cos(a), 0, -.62]); w_ = feather(v[m] + n * .004, d, n, rng.uniform(.55, .95), rng.uniform(.030, .050), bend=.30 + .25 * rng.random(), lift=.07, cam=.32, nu=7, nt=24, thick=.010, tip=.35, curl=rng.uniform(-.05, .05)); rm = np.hypot(w_[0][:, 0], w_[0][:, 2])
    if (w_[0][rm > R - .02, 1] < -.02).any() or rm.max() > R + .12: continue
    plume.append((r, w_))
plume = [p for _, p in sorted(plume, key=lambda z: -z[0])]
# сизое крыло: черепица кроющих и длинные плечевые перья
wing, tone = [], []
def lay(x, z, d, L, W, c, **k):
    p, n = on_skin(x, z)
    if n[1] > .45: return
    V_, F_, u_ = feather(p + n * k.pop('up', .01), d, n, L, W, **k); rm = np.hypot(V_[:, 0], V_[:, 2]); q_ = np.minimum(1, (R - .02 + .004 * rng.random()) / rm); V_[:, 0] *= q_; V_[:, 2] *= q_; V_[:, 1] = np.maximum(V_[:, 1], np.interp(rm, [R - .13, R - .02], [-1., -.20])); V_[:, 1] = np.minimum(V_[:, 1], .14); w_ = (V_, F_, u_)
    wing.append(w_); tone.append(np.repeat(c * rng.uniform(.9, 1.1), len(wing[-1][0])))
for row in range(27 if ICON else 12):
    for q in range(40 if ICON else 20):
        a = .02 - q * .112 - (row % 2) * .056; x = a - row * .034; z = -.74 - row * .098 - .15 * (a + 1.0) ** 2 - .10 * max(0, a + .55)
        if x * x + z * z > (R - .04) ** 2: continue
        if x * x + z * z > (R + .06) ** 2: continue
        lay(x, z, np.array([-.90, 0, -.30 - .075 * row]), .36 + .022 * row, .100 + .003 * row, lerp(1.05, .42 if ICON else .36, min(1, row / (16 if ICON else 10))), bend=.40, lift=.12, cam=.24, nu=11, nt=18, thick=.014, tip=.62)
wv, wf, wu = join(wing)
np.savez('out/icon.npz' if ICON else 'out/bust.npz', v=v, f=f, uv=uv, ink=ink, grey=grey, vu=vu, fu=fu, vl=vl, fl=fl, vb=vb, fb=fb, eyep=np.array([e[0] for e in eyes]), eyen=np.array([e[1] for e in eyes]), wing_v=wv, wing_f=wf, wing_u=wu, wing_t=np.concatenate(tone),
         **{k + n: a for k, Q in (('crest', crest), ('plume', plume)) for n, a in zip(('_v', '_f', '_u'), join(Q))})
print('готово', round(time.time() - t0, 1), 'перьев', len(wing) + len(plume) + len(crest))
