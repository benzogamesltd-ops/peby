import bpy, sys, math, time, json, numpy as np, addon_utils, warnings
warnings.filterwarnings('ignore'); addon_utils.enable('cycles', default_set=True)
A = dict(a.split('=') for a in sys.argv[1:]); g = lambda k, d: type(d)(A.get(k, d))
W, SP, OUT = g('w', 512), g('spp', 48), A.get('out', '/tmp/shots/bust.png'); ANG = [float(a) for a in A.get('ang', '-16').split(',')]; PLATE = A.get('plate', 'round'); BACK = g('back', 0); TILT = g('tilt', 0.)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
root = bpy.data.objects.new('root', None); sc.collection.objects.link(root)

def mat(name, col=(.8, .8, .8), rough=.4, metal=0., coat=0., crough=.03, sss=0., **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; i = b.inputs
    i['Base Color'].default_value = (*col, 1); i['Roughness'].default_value = rough; i['Metallic'].default_value = metal; i['Coat Weight'].default_value = coat; i['Coat Roughness'].default_value = crough
    if sss: i['Subsurface Weight'].default_value = sss; i['Subsurface Radius'].default_value = (.12, .09, .07); i['Subsurface Scale'].default_value = .5
    return m, m.node_tree, b
def obj(name, v, f, m, smooth=True, uv=None, attr=None, sharp=0):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in np.asarray(v).tolist()], [], np.asarray(f).tolist()); me.update()
    if smooth: me.shade_smooth()
    if sharp: me.set_sharp_from_angle(angle=sharp)
    if uv is not None:
        l = me.uv_layers.new(name='UV'); vi = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', vi); l.data.foreach_set('uv', np.asarray(uv)[vi].astype(np.float32).ravel())
    if attr is not None:
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.asarray(attr, np.float32).ravel())
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.parent = root; me.materials.append(m); return o

WHITE, INK = (.80, .79, .77), (.012, .013, .018)
por, nt, b = mat('porcelain', WHITE, .28, coat=.8, sss=.12); at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Col'; nt.links.new(at.outputs['Color'], b.inputs['Base Color'])
def scales(n=512):                                             # мелкое оперение: черепица из вытянутых перьев
    y, x = np.mgrid[0:n, 0:n] / n; h = np.zeros((n, n))
    for r_ in range(-2, 3):
        for k in range(-2, 3):
            cy = r_ * .5; cx = k + (.5 if r_ % 2 else 0); q = (y - cy) / 1.05; u_ = (x - cx) / .56; w_ = np.sqrt(np.clip(1 - np.clip((q - .55) / .45, 0, 1) ** 2, 0, 1)); ins = (q > 0) & (q < 1) & (np.abs(u_) < w_)
            z = .25 + .75 * q - .25 * (u_ / np.maximum(w_, .05)) ** 2 + .12 * np.exp(-(u_ / .05) ** 2); h = np.where(ins, np.maximum(h, z * (q < 1)), h)
    return h.astype(np.float32)
im0 = bpy.data.images.new('sc', 512, 512, alpha=False, float_buffer=True); h0 = scales(); im0.colorspace_settings.name = 'Non-Color'; im0.pixels.foreach_set(np.stack([h0, h0, h0, np.ones_like(h0)], -1).ravel())
tx0 = nt.nodes.new('ShaderNodeTexImage'); tx0.image = im0; u0 = nt.nodes.new('ShaderNodeUVMap'); nt.links.new(u0.outputs[0], tx0.inputs[0]); b0 = nt.nodes.new('ShaderNodeBump'); b0.inputs['Strength'].default_value = g('sc', .22); b0.inputs['Distance'].default_value = .03; nt.links.new(tx0.outputs[0], b0.inputs['Height']); nt.links.new(b0.outputs[0], b.inputs['Normal'])
# тонкие бороздки бородок пера
plum, nt, b = mat('plume', WHITE, .3, coat=.7, sss=.1)
tc = nt.nodes.new('ShaderNodeUVMap'); wv = nt.nodes.new('ShaderNodeTexWave'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.2, 14, 1); bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .10; bp.inputs['Distance'].default_value = .02
wv.bands_direction = 'DIAGONAL'; wv.inputs['Scale'].default_value = 1.6; nt.links.new(tc.outputs[0], mp.inputs[0]); nt.links.new(mp.outputs[0], wv.inputs[0]); nt.links.new(wv.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
ink, _, b = mat('ink', (.004, .0045, .0065), .40, coat=.25, crough=.12); b.inputs['Specular IOR Level'].default_value = .35; gold = mat('gold', (1.0, .60, .15), .19, 1.)[0]; goldb = mat('goldb', (1.0, .52, .09), .22, 1.)[0]; goldd = mat('gold2', (.95, .44, .07), .27, 1.)[0]
iris = mat('iris', (1., .60, .06), .25, .2, coat=1.)[0]; pup = mat('pupil', (.003, .003, .004), .05, coat=1.)[0]

D = np.load(A.get('npz', 'out/bust.npz'))
c = np.ones((len(D['v']), 4)); w = np.array(WHITE); c[:, :3] = w; k = D['ink'][:, None]; c[:, :3] = c[:, :3] * (1 - k) + np.array(INK) * k; k = D['grey'][:, None]; c[:, :3] = c[:, :3] * (1 - k) + np.array((.10, .125, .165)) * k
obj('body', D['v'], D['f'], por, attr=c, uv=D['uv']); obj('bill1', D['vu'], D['fu'], goldb); obj('bill2', D['vl'], D['fl'], goldd)
slate, nt, b = mat('slate', (.2, .24, .3), .38, coat=.5); at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Col'; nt.links.new(at.outputs['Color'], b.inputs['Base Color'])
wu = nt.nodes.new('ShaderNodeUVMap'); wv = nt.nodes.new('ShaderNodeTexWave'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.2, 9, 1); bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .16; bp.inputs['Distance'].default_value = .02
wv.bands_direction = 'DIAGONAL'; wv.inputs['Scale'].default_value = 1.6; nt.links.new(wu.outputs[0], mp.inputs[0]); nt.links.new(mp.outputs[0], wv.inputs[0]); nt.links.new(wv.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
tn = D['wing_t'][:, None]; ed = np.clip((np.abs(D['wing_u'][:, :1]) - .62) / .3, 0, 1) * .55 + np.clip((D['wing_u'][:, 1:] - .8) / .2, 0, 1) * .3; wc = np.ones((len(tn), 4)); wc[:, :3] = np.clip(np.array((.125, .155, .20)) * tn * (1 + 1.5 * ed), 0, .8); obj('wing', D['wing_v'], D['wing_f'], slate, uv=D['wing_u'], attr=wc, sharp=.9)
obj('brow', D['vb'], D['fb'], ink)
for n, m in (('crest', ink), ('plume', plum)): obj(n, D[n + '_v'], D[n + '_f'], m, uv=D[n + '_u'], sharp=.9)
def ball(p, r, m, sq=1., n=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, radius=r, location=tuple(p)); o = bpy.context.object; o.data.shade_smooth(); o.data.materials.append(m); o.parent = root
    if n is not None: import mathutils; o.rotation_euler = mathutils.Vector(tuple(n)).to_track_quat('Z', 'Y').to_euler(); o.scale = (1, 1, sq)
    return o
for p, n in zip(D['eyep'], D['eyen']): ball(p - n * .02, .108, ink, .62, n); ball(p - n * .002, .092, iris, .80, n); ball(p + n * .047, .046, pup, .66, n)

def lathe(name, prof, m, seg=256):
    p = np.array(prof, float); th = np.linspace(0, 2 * np.pi, seg, endpoint=False); v = np.stack([p[:, None, 0] * np.cos(th), np.repeat(p[:, None, 1], seg, 1), p[:, None, 0] * np.sin(th)], -1).reshape(-1, 3)
    i = np.arange(len(p) * seg).reshape(len(p), seg); j = np.roll(i, -1, 1); f = np.stack([i[:-1], i[1:], j[1:], j[:-1]], -1).reshape(-1, 4); return obj(name, v, f, m)
def orn(n=1024, N=63):                                         # гильош: ступенчатые ромбы и крестики, как в вышивке
    y, x = np.mgrid[0:n, 0:n]; X = np.abs(np.floor(x * N / n) - N // 2); Y = np.abs(np.floor(y * N / n) - N // 2); d = X + Y; st = ((d // 3) % 2 == 0) & (d % 24 > 5); a, b = (X + 12) % 24 - 12, Y % 24 - 0
    for cx, cy in ((0, 0), (12, 12), (24, 0), (0, 24), (24, 24), (36, 12), (12, 36)): st = np.where(np.abs(X - cx) + np.abs(Y - cy) <= 4, (np.minimum(np.abs(X - cx), np.abs(Y - cy)) == 0) & (np.abs(X - cx) + np.abs(Y - cy) <= 2), st)
    fx, fy = (x * N / n) % 1, (y * N / n) % 1; stitch = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)); return (st * np.clip(stitch / .16, 0, 1)).astype(np.float32)
im = bpy.data.images.new('orn', 1024, 1024, alpha=False, float_buffer=True); h = orn(); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.stack([h, h, h, np.ones_like(h)], -1).ravel())
RED = (.60, .004, .022); en, nt, b = mat('enamel', RED, .34, .6, coat=.6, crough=.12)
tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = im; tx.extension = 'REPEAT'; co = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (math.pi / 2, 0, 0); mp.inputs['Scale'].default_value = (.25,) * 3; mp.inputs['Location'].default_value = (.5, .5, 0)
sep = nt.nodes.new('ShaderNodeSeparateXYZ'); cmb = nt.nodes.new('ShaderNodeCombineXYZ'); nt.links.new(co.outputs['Object'], sep.inputs[0]); 
for a_, b_ in (('X', 'X'), ('Z', 'Y')):
    q = nt.nodes.new('ShaderNodeMath'); q.operation = 'MULTIPLY_ADD'; q.inputs[1].default_value = .25; q.inputs[2].default_value = .5; nt.links.new(sep.outputs[a_], q.inputs[0]); nt.links.new(q.outputs[0], cmb.inputs[b_])
nt.links.new(cmb.outputs[0], tx.inputs[0]); bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .45; bp.inputs['Distance'].default_value = .035; nt.links.new(tx.outputs[0], bp.inputs['Height']); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; oc = g('oc', 1.); mx.inputs[6].default_value = (.63 - .13 * oc, .006 - .003 * oc, .026 - .009 * oc, 1); mx.inputs[7].default_value = (.63 + .23 * oc, .006 + .010 * oc, .026 + .022 * oc, 1); nt.links.new(tx.outputs[0], mx.inputs[0]); nt.links.new(mx.outputs[2], b.inputs['Base Color']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
geo = nt.nodes.new('ShaderNodeNewGeometry'); nt.links.new(geo.outputs['Normal'], b.inputs['Coat Normal'])
R = 1.9
if PLATE == 'round':
    lathe('dish', [(1e-4, .13)] + [(r, .13 * (1 - (r / R) ** 2)) for r in np.linspace(.1, R, 24)], en)
    front = [(R - .015, .03)] + [(R + .115 - .125 * math.cos(a), -.17 - .12 * math.sin(a)) for a in np.linspace(0, math.pi, 22)]
    if BACK:
        YB = .20; lathe('rim', front + [(R + .24, .02)] + [(R + .115 + .125 * math.cos(a), .23 + .12 * math.sin(a)) for a in np.linspace(0, math.pi, 22)] + [(R - .015, YB)], gold); lathe('dish2', [(R, YB)] + [(q, YB) for q in np.linspace(R - .1, .1, 24)] + [(1e-4, YB)], en)
        silver = mat('silver', (.93, .94, .96), .24, 1.)[0]; white = mat('white', (.83, .82, .80), .27, coat=.8, sss=.10)[0]; hair = mat('hair', (.74, .74, .75), .33, coat=.6)[0]; steel = mat('steel', (.80, .83, .88), .27, 1.)[0]; redm = mat('redm', (.62, .006, .028), .30, .5, coat=.6, crough=.1)[0]; dark = mat('dark', (.10, .012, .02), .4, .3, coat=.4)[0]
        Q = np.load('out/pahonia.npz'); k, kh = .915, .62
        for n, m in (('horse', white), ('hair', hair), ('rider', steel), ('blade', silver), ('shield', silver), ('rim', gold), ('cross', goldb), ('cloth', redm), ('gold', gold), ('scab', dark)):
            v = Q[n + '_v']; obj('p_' + n, np.c_[-v[:, 0] * k + .03, YB - v[:, 1] * kh, v[:, 2] * k - .06], Q[n + '_f'], m)
    else: lathe('rim', front + [(R + .24, .02), (R + .24, .16), (R + .20, .22), (1e-4, .24)], gold)

elif PLATE == 'flat': obj('plane', [(-12, .13, -12), (12, .13, -12), (12, .13, 12), (-12, .13, 12)], [(0, 1, 2, 3)], en, smooth=False)

def area(loc, tgt, size, e, col=(1, 1, 1), sy=None):
    import mathutils
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = size; l.color = col
    if sy: l.shape = 'RECTANGLE'; l.size_y = sy
    o = bpy.data.objects.new('l', l); o.location = loc; o.rotation_euler = (mathutils.Vector(tgt) - mathutils.Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o); return o
area((-5, -7, 6.5), (0, 0, 0), 4.0, 900); sl = area((6.5, -4, 2.5), (0, 0, .3), 1.6, 420, (1, .97, .92), 6); fl = area((0, -9, -5), (0, 0, 0), 4, 170, (1, .93, .92)); fl.visible_glossy = PLATE == 'round'; sl.visible_glossy = not g('noref', 0); area((-7, 1.5, 1), (0, -.4, .6), 1.2, 260, (.92, .96, 1), 6)
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; nt = wd.node_tree; bg = nt.nodes['Background']; co = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); rm = nt.nodes.new('ShaderNodeValToRGB'); mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -1
nt.links.new(co.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs['Z'], mr.inputs[0]); nt.links.new(mr.outputs[0], rm.inputs[0]); nt.links.new(rm.outputs[0], bg.inputs[0]); e = rm.color_ramp.elements; e[0].color = (.05, .04, .045, 1); e[1].color = (.95, .97, 1, 1); e[0].position = .30; e[1].position = .95; bg.inputs[1].default_value = .42

cam = bpy.data.cameras.new('c');  cam.sensor_width = 36; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; CX, CZ, DIST, SPAN = g('cx', .30), g('cz', .0), 15., g('span', 5.3)
cam.lens = 36 * DIST / SPAN; co.location = (CX, -DIST, CZ + DIST * math.sin(math.radians(g('elev', 4.)))); import mathutils; co.rotation_euler = (mathutils.Vector((CX, 0, CZ)) - co.location).to_track_quat('-Z', 'Y').to_euler()
r = sc.render; r.resolution_x = W; r.resolution_y = int(W * g('asp', 1.)); r.film_transparent = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '8'
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = g('exp', 0.)
cy = sc.cycles; cy.samples = SP; cy.use_denoising = True; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.max_bounces = 6; cy.caustics_reflective = False; cy.caustics_refractive = False; r.use_persistent_data = True
try: cy.denoiser = 'OPENIMAGEDENOISE'
except Exception as ex: print('денойзер', ex)
if g('nobird', 0):
    for o in list(root.children):
        if o.name.split('.')[0] in ('body', 'bill1', 'bill2', 'wing', 'brow', 'crest', 'plume', 'Sphere', 'dish'): bpy.data.objects.remove(o)
SPIN = g('spin', 0)
if SPIN:                                                       # оборот с разгоном и торможением: клюв сначала идёт к зрителю
    q = np.arange(SPIN) / SPIN; e_ = .32 * q + .68 * (.5 - .5 * np.cos(np.pi * q)); ANG = [ANG[0] - 360 * x for x in (q if g('even', 0) else e_)]
t = time.time()
for n, a in enumerate(ANG):
    root.rotation_euler = (math.radians(TILT), 0, math.radians(a)); r.filepath = OUT if len(ANG) == 1 else OUT.replace('.png', f'_{n:02d}.png'); bpy.ops.render.render(write_still=True)
print('кадров', len(ANG), 'сек', round(time.time() - t, 1))
