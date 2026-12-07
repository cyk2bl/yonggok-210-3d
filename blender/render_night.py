# 2BL 야간 경관조명 실사 렌더 (Blender 5.x, Cycles)
# usage: blender -b -P render_night.py -- scene.json out_dir [views] [samples] [res_x]
#   scene.json : 웹 페이지(index.html + lights.js + signs.js)에서 그대로 뽑은 월드 좌표 형상
#   three.js(x=동, y=위, z=남) -> Blender(X=동, Y=북, Z=위) : (x, -z, y)
import bpy, bmesh, json, math, sys, os
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SCENE_JSON = argv[0]
OUT = argv[1]
VIEWS = (argv[2] if len(argv) > 2 else 'aerial,d210,d205').split(',')
SAMPLES = int(argv[3]) if len(argv) > 3 else 96
RES_X = int(argv[4]) if len(argv) > 4 else 1600
os.makedirs(OUT, exist_ok=True)

# ---- 값: 안티그래비티(Gemini) 제안 + 승인본 사양(3000K, 24W 선형 LED, 30°)
P = dict(
    world_top='#070a10', world_horizon='#1b2230', world_strength=3.0,
    moon_rgb=(0.55, 0.66, 1.0), moon_strength=0.42,
    facade_albedo=(0.50, 0.49, 0.46),
    led_rgb=(1.0, 0.47, 0.19),          # 3000K 흑체색(선형 RGB) — 조명은 가능하면 색온도 3000K를 직접 지정
    strip_strength=48.0,                # 캐노피 LED 선(발광면)
    canopy_wash_w=40.0,                 # 등기구 1개당 W. 옥상 바닥에서 캐노피(위)로 비추는 면광원 하나로 근사(퍼짐 110°)
    window_strength=4.0,
    sign_rgb=(1.0, 0.97, 0.90), sign_strength=4.0,
    exposure=-0.2,
    tree_uplight_w=80.0,
    bollard_w=70.0,               # 조경 수목 투광(승인 시뮬레이션의 단지 내 조경조명 느낌)
)

def hex_rgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

def set_k(light, k):   # 색온도 지정(Blender 버전에 따라 속성이 없으면 RGB로)
    try:
        light.use_temperature = True; light.temperature = k; light.color = (1, 1, 1)
    except Exception:
        light.color = P['led_rgb']

def tb(p):  # three -> blender
    return (p[0], -p[2], p[1])

# ---- clean
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# ---- load
with open(SCENE_JSON, encoding='utf-8') as f:
    S = json.load(f)

def mat_principled(name, rgb, rough=0.8, metal=0.0, emit=None, emit_strength=0.0, vcol=False, vcol_mul=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if vcol:
        a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
        mul = nt.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'
        mul.inputs['Factor'].default_value = 1.0
        nt.links.new(a.outputs['Color'], mul.inputs['A']); mul.inputs['B'].default_value = (vcol_mul, vcol_mul, vcol_mul, 1)
        nt.links.new(mul.outputs['Result'], b.inputs['Base Color'])
    if emit is not None:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = emit_strength
    return m

def mat_emission(name, rgb, strength, vcol=False):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission')
    e.inputs['Strength'].default_value = strength
    if vcol:
        a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
        nt.links.new(a.outputs['Color'], e.inputs['Color'])
    else:
        e.inputs['Color'].default_value = (*rgb, 1)
    nt.links.new(e.outputs['Emission'], o.inputs['Surface'])
    return m

def build(name, recs, material, with_col=False):
    verts, faces, cols = [], [], []
    for r in recs:
        p = r['pos']; base = len(verts); n = len(p) // 3
        verts.extend(tb(p[3 * i:3 * i + 3]) for i in range(n))
        idx = r['idx'] if r.get('idx') else list(range(n))
        faces.extend((base + idx[i], base + idx[i + 1], base + idx[i + 2]) for i in range(0, len(idx) - 2, 3))
        if with_col:
            c = r.get('col')
            if c and len(c) >= 3 * n: cols.extend(tuple(c[3 * i:3 * i + 3]) for i in range(n))
            else:
                rgb = hex_rgb(r['color']) if r.get('color') else (0.5, 0.5, 0.5)
                cols.extend([rgb] * n)
    if not verts: return None
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.validate(); me.update()
    if with_col:
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        flat = []
        for c in cols: flat.extend((c[0], c[1], c[2], 1.0))
        ca.data.foreach_set('color', flat)
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    me.materials.append(material)
    for poly in me.polygons: poly.use_smooth = False
    return ob

def mat_facade(name, rgb):
    # 층고 2.83m마다 유리 띠 + 3.4m 간격 멀리언(수직 벽면에만) — 매스 모형을 아파트 입면처럼 보이게
    m = mat_principled(name, rgb, rough=0.85); nt = m.node_tree; b = nt.nodes['Principled BSDF']
    geo = nt.nodes.new('ShaderNodeNewGeometry'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(geo.outputs['Position'], sep.inputs['Vector'])
    nsep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(geo.outputs['Normal'], nsep.inputs['Vector'])
    def mth(op, a, bval=None, b2=None):
        n = nt.nodes.new('ShaderNodeMath'); n.operation = op
        if isinstance(a, float): n.inputs[0].default_value = a
        else: nt.links.new(a, n.inputs[0])
        if bval is not None:
            if isinstance(bval, float): n.inputs[1].default_value = bval
            else: nt.links.new(bval, n.inputs[1])
        return n.outputs[0]
    band = mth('LESS_THAN', mth('FRACT', mth('DIVIDE', sep.outputs['Z'], 2.83)), 0.4)
    along = mth('ADD', sep.outputs['X'], sep.outputs['Y'])
    mull = mth('GREATER_THAN', mth('FRACT', mth('DIVIDE', along, 3.4)), 0.12)
    vert = mth('LESS_THAN', mth('ABSOLUTE', nsep.outputs['Z']), 0.5)
    glass = mth('MULTIPLY', mth('MULTIPLY', band, mull), vert)
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    nt.links.new(glass, mix.inputs['Factor']); mix.inputs['A'].default_value = (*rgb, 1); mix.inputs['B'].default_value = (0.03, 0.036, 0.045, 1)
    nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    rmix = nt.nodes.new('ShaderNodeMapRange'); nt.links.new(glass, rmix.inputs['Value']); rmix.inputs['To Min'].default_value = 0.85; rmix.inputs['To Max'].default_value = 0.08
    nt.links.new(rmix.outputs['Result'], b.inputs['Roughness'])
    return m

objs = S['objs']
cat = lambda c: [o for o in objs if o['cat'] == c]

M_facade = mat_facade('facade', P['facade_albedo'])   # 페이지 정점색(일조 표시)은 쓰지 않음
M_out = mat_principled('outside', (0.35, 0.35, 0.36), rough=0.9, vcol=True, vcol_mul=0.8)
M_ground = mat_principled('ground', (0.25, 0.25, 0.25), rough=0.95, vcol=True, vcol_mul=0.55)
M_fac = mat_principled('facility', (0.4, 0.4, 0.4), rough=0.85, vcol=True, vcol_mul=0.8)
M_tree = mat_principled('tree', (0.2, 0.3, 0.15), rough=0.9, vcol=True, vcol_mul=1.0)
M_frame = mat_principled('canopy_frame', (0.62, 0.50, 0.38), rough=0.55, metal=0.0)   # 밝은 목재톤 루버(승인 시뮬레이션 색감)
M_strip = mat_emission('canopy_led', P['led_rgb'], P['strip_strength'])
_bb = M_strip.node_tree.nodes.new('ShaderNodeBlackbody'); _bb.inputs['Temperature'].default_value = 3000
M_strip.node_tree.links.new(_bb.outputs['Color'], M_strip.node_tree.nodes['Emission'].inputs['Color'])
M_win = mat_emission('windows', None, P['window_strength'], vcol=True)

build('dongs', cat('dong'), M_facade)
build('outside', cat('outside'), M_out, with_col=True)
build('ground', cat('ground'), M_ground, with_col=True)
build('facilities', cat('facility'), M_fac, with_col=True)
build('trees', cat('tree'), M_tree, with_col=True)
build('canopy_frame', [o for o in cat('canopy') if o.get('sub') == 'frame'], M_frame)
build('canopy_led', [o for o in cat('canopy') if o.get('sub') == 'strip'], M_strip)
build('windows', cat('windows'), M_win, with_col=True)

# ---- canopy wash: 옥상 바닥에서 캐노피 루버를 비추는 면광원(위로 투사 근사) + 은은한 점광
for c in S['canopies']:
    cx, cz = c['center']; roof = c['roof']
    L = bpy.data.lights.new('wash-' + c['dong'], 'AREA'); L.shape = 'RECTANGLE'
    L.size = max(c['Lc'] - 0.8, 1.0); L.size_y = max(c['Wc'] - 0.8, 1.0)
    L.energy = P['canopy_wash_w'] * c['n']; set_k(L, 3000); L.spread = math.radians(110)
    ob = bpy.data.objects.new('wash-' + c['dong'], L); sc.collection.objects.link(ob)
    ob.location = (cx, -cz, roof + 0.35); ob.rotation_mode = 'XYZ'   # 옥상 바닥에서 캐노피 쪽(위)으로 투사
    # 캐노피 긴 축 방향 맞추기: 프레임 중심 근처 LED 선 꼭짓점으로 축 추정
    pts = []
    for o in cat('canopy'):
        if o['name'] != 'canopy-' + c['dong'] or o.get('sub') != 'strip': continue
        p = o['pos']; pts = [(p[i], p[i + 2]) for i in range(0, len(p), 3)]
    if pts:
        mx = sum(q[0] for q in pts) / len(pts); mz = sum(q[1] for q in pts) / len(pts)
        sxx = sum((q[0] - mx) ** 2 for q in pts); szz = sum((q[1] - mz) ** 2 for q in pts); sxz = sum((q[0] - mx) * (q[1] - mz) for q in pts)
        ang = 0.5 * math.atan2(2 * sxz, sxx - szz)
        ob.rotation_euler = (math.pi, 0, ang)
    P2 = bpy.data.lights.new('glow-' + c['dong'], 'POINT'); P2.energy = 90; set_k(P2, 3000); P2.shadow_soft_size = 2.5
    o2 = bpy.data.objects.new('glow-' + c['dong'], P2); sc.collection.objects.link(o2); o2.location = (cx, -cz, roof + 2.2)

# ---- 조경 투광: 나무 밑동마다 따뜻한 작은 점광(경관조명 계획의 조경등 위치는 자료에 없어 수목 위치로 대신함)
trunks = [o for o in cat('tree') if o.get('color') and o['color'].lower() != '#4a2111']   # 수관(잎)마다 하나
for i, o in enumerate(trunks):
    p = o['pos']; xs = p[0::3]; ys = p[1::3]; zs = p[2::3]
    x = sum(xs) / len(xs); z = sum(zs) / len(zs); y = min(ys) - 2.0
    Lt = bpy.data.lights.new('tree-%d' % i, 'POINT'); Lt.energy = P['tree_uplight_w']; set_k(Lt, 3000); Lt.shadow_soft_size = 0.4
    ot = bpy.data.objects.new('tree-%d' % i, Lt); sc.collection.objects.link(ot); ot.location = (x + 0.8, -z, y + 0.4)
print('tree uplights', len(trunks))

# ---- 보행로 볼라드(동 둘레 약 5m 밖, 12m 간격) — 승인 시뮬레이션의 단지 내 조경·보행 조명 느낌(위치는 임의)
def hull(pts):
    pts = sorted(set(pts))
    if len(pts) < 3: return pts
    def cr(o, a, b): return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cr(up[-2], up[-1], p) <= 0: up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]
nb_ = 0
for o in cat('dong'):
    p = o['pos']; ys = p[1::3]; y0 = min(ys)
    pts = [(round(p[i], 1), round(-p[i + 2], 1)) for i in range(0, len(p), 3) if p[i + 1] < y0 + 1.5]
    H = hull(pts)
    if len(H) < 3: continue
    cx = sum(q[0] for q in H) / len(H); cy = sum(q[1] for q in H) / len(H)
    for i in range(len(H)):
        a, b = Vector((*H[i], 0)), Vector((*H[(i + 1) % len(H)], 0))
        e = b - a; L = e.length
        if L < 1: continue
        nrm = Vector((e.y, -e.x, 0)).normalized()
        if nrm.dot(Vector(((a.x + b.x) / 2 - cx, (a.y + b.y) / 2 - cy, 0))) < 0: nrm = -nrm
        k = max(1, int(L // 12))
        for j in range(k):
            q = a + e * ((j + 0.5) / k) + nrm * 5.0
            Lb = bpy.data.lights.new('bol-%d' % nb_, 'POINT'); Lb.energy = P['bollard_w']; set_k(Lb, 3000); Lb.shadow_soft_size = 0.15
            ob_ = bpy.data.objects.new('bol-%d' % nb_, Lb); sc.collection.objects.link(ob_); ob_.location = (q.x, q.y, y0 + 0.9); nb_ += 1
print('bollards', nb_)

# ---- signs: 채널 글자(두께 8cm), 전면 발광, 벽에서 띄움
M_sign = mat_principled('sign', (0.85, 0.86, 0.88), rough=0.35, emit=P['sign_rgb'], emit_strength=P['sign_strength'])
for s in S['signs']:
    nx, nz = s['normal']; nb = Vector((nx, -nz, 0)).normalized()
    right = Vector((-nb.y, nb.x, 0)); up = Vector((0, 0, 1))
    if s['vertical']: X, Y = Vector((0, 0, -1)), right
    else: X, Y = right, up
    Z = X.cross(Y)
    cu = bpy.data.curves.new('sign-' + s['dong'], 'FONT'); cu.body = s['text']
    cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = 0.04; cu.space_character = 1.15
    ob = bpy.data.objects.new('sign-' + s['dong'], cu); sc.collection.objects.link(ob)
    ob.data.materials.append(M_sign)
    bpy.context.view_layer.update()
    long_ = s['h'] if s['vertical'] else s['w']; short = s['w'] if s['vertical'] else s['h']
    d = ob.dimensions; k = min(long_ * 0.96 / max(d.x, 1e-3), short * 0.75 / max(d.y, 1e-3))
    off = s.get('off', 0.12) + 0.04
    c = Vector(tb(s['center'])) + nb * off
    ob.matrix_world = Matrix((
        (X.x * k, Y.x * k, Z.x * k, c.x),
        (X.y * k, Y.y * k, Z.y * k, c.y),
        (X.z * k, Y.z * k, Z.z * k, c.z),
        (0, 0, 0, 1)))

# ---- world: 남색 하늘 그라데이션 + 약한 달빛
w = bpy.data.worlds.new('night'); sc.world = w; w.use_nodes = True
nt = w.node_tree; nt.nodes.clear()
out = nt.nodes.new('ShaderNodeOutputWorld'); bg = nt.nodes.new('ShaderNodeBackground')
tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); ramp = nt.nodes.new('ShaderNodeValToRGB')
nt.links.new(tc.outputs['Generated'], sep.inputs['Vector']); nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
ramp.color_ramp.elements[0].position = 0.5; ramp.color_ramp.elements[0].color = (*hex_rgb(P['world_horizon']), 1)
ramp.color_ramp.elements[1].position = 0.85; ramp.color_ramp.elements[1].color = (*hex_rgb(P['world_top']), 1)
nt.links.new(ramp.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = P['world_strength']
nt.links.new(bg.outputs['Background'], out.inputs['Surface'])
moon = bpy.data.lights.new('moon', 'SUN'); moon.energy = P['moon_strength']; moon.color = P['moon_rgb']; moon.angle = math.radians(1.5)
mo = bpy.data.objects.new('moon', moon); sc.collection.objects.link(mo); mo.rotation_euler = (math.radians(50), 0, math.radians(-140))

# ---- render settings
sc.render.engine = 'CYCLES'
cy = sc.cycles; cy.samples = SAMPLES; cy.use_denoising = True
cy.max_bounces = 6; cy.caustics_reflective = False; cy.caustics_refractive = False
dev = 'CPU'
try:
    pref = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try:
            pref.compute_device_type = t; pref.get_devices()
            gpus = [d for d in pref.devices if d.type == t]
            if gpus:
                for d in pref.devices: d.use = (d.type == t)
                cy.device = 'GPU'; dev = t; break
        except Exception:
            pass
except Exception as e:
    print('GPU setup failed', e)
print('RENDER DEVICE', dev)
sc.render.resolution_x = RES_X; sc.render.resolution_y = int(RES_X * 0.625); sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'PNG'
try:
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception:
    try: sc.view_settings.view_transform = 'Filmic'; sc.view_settings.look = 'Medium High Contrast'
    except Exception: pass
sc.view_settings.exposure = P['exposure']

def camera(name, eye, target, lens):
    cd = bpy.data.cameras.new(name); cd.lens = lens; cd.clip_end = 5000
    co = bpy.data.objects.new(name, cd); sc.collection.objects.link(co)
    co.location = eye
    d = Vector(target) - Vector(eye); co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return co

def sign_of(k):
    return next(s for s in S['signs'] if s['dong'] == k)

views = {}
views['aerial'] = (tb((-228, 430, 378)), tb((70, 70, 80)), 32)
s = sign_of('210'); n = s['normal']; c = s['center']
views['d210'] = (tb((c[0] + n[0] * 190, 205, c[2] + n[1] * 190)), tb((c[0] + n[0] * 10, c[1] - 30, c[2] + n[1] * 10)), 45)
s = sign_of('205'); n = s['normal']; c = s['center']
views['d205'] = (tb((c[0] + n[0] * 185, 200, c[2] + n[1] * 185)), tb((c[0] + n[0] * 10, c[1] - 12, c[2] + n[1] * 10)), 45)

for v in VIEWS:
    if v not in views: continue
    eye, tgt, lens = views[v]
    sc.camera = camera('cam-' + v, eye, tgt, lens)
    sc.render.filepath = os.path.join(OUT, 'night_' + v + '.png')
    bpy.ops.render.render(write_still=True)
    print('WROTE', sc.render.filepath)
