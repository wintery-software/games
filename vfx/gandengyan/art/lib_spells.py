"""What the spell and paradox cards' scenes share: grown-up people (MakeHuman's CC0 body, skin, eyes, hair and clothes, fitted as
MakeHuman fits them and posed by the same bones), the scientist, robes, ice, playing cards from the game's own prints, lightning,
volumes, Poly Haven's models."""
import glob, math, os

import bpy
import numpy as np
from mathutils import Matrix, Vector

import kit


def sys_(*p):
    return os.path.join(kit.ASSETS, 'mhsys', *p)


# Reading MakeHuman's files.

def read_obj(path):
    v, vt, faces, uvs = [], [], [], []
    for line in open(path, errors='replace'):
        k = line.split()
        if not k:
            continue
        if k[0] == 'v':
            v.append([float(x) for x in k[1:4]])
        elif k[0] == 'vt':
            vt.append([float(x) for x in k[1:3]])
        elif k[0] == 'f':
            c = [x.split('/') for x in k[1:]]
            faces.append([int(x[0]) - 1 for x in c])
            uvs.append([vt[int(x[1]) - 1] if len(x) > 1 and x[1] else (0, 0) for x in c])
    return np.array(v), faces, uvs


def read_mhclo(path):
    out = dict(refs=[], w=[], off=[], scale={}, delete=set(), obj=None, mat=None)
    mode = None
    for line in open(path, errors='replace'):
        if line.startswith('#'):
            continue
        k = line.split()
        if not k:
            continue
        if k[0] in ('x_scale', 'y_scale', 'z_scale'):
            out['scale'][k[0][0]] = (int(k[1]), int(k[2]), float(k[3]))
        elif k[0] == 'obj_file':
            out['obj'] = k[1]
        elif k[0] == 'material':
            out['mat'] = k[1]
        elif k[0] == 'verts':
            mode = 'verts'
        elif k[0] == 'delete_verts':
            mode = 'delete'
        elif mode == 'verts' and k[0].lstrip('-').isdigit():
            if len(k) == 1:
                out['refs'].append([int(k[0])] * 3), out['w'].append([1, 0, 0]), out['off'].append([0, 0, 0])
            elif len(k) >= 9:
                out['refs'].append([int(x) for x in k[:3]]), out['w'].append([float(x) for x in k[3:6]]), out['off'].append([float(x) for x in k[6:9]])
            else:
                mode = None
        elif mode == 'delete' and k[0].isdigit():
            i = 0
            while i < len(k):
                if i + 2 < len(k) and k[i + 1] == '-':
                    out['delete'].update(range(int(k[i]), int(k[i + 2]) + 1))
                    i += 3
                else:
                    out['delete'].add(int(k[i]))
                    i += 1
        elif k[0].isalpha():
            mode = None
    for key in ('refs', 'w', 'off'):
        out[key] = np.array(out[key], float)
    out['refs'] = out['refs'].astype(int)
    return out


def tex(path, colour=True):
    im = bpy.data.images.load(path, check_existing=True)
    if not colour:
        im.colorspace_settings.name = 'Non-Color'
    return im


# Materials.

def skin_mat(name, skin):
    m = kit.Mat(name)
    n = m.new('ShaderNodeTexImage')
    n.image = tex(glob.glob(sys_('skins', skin, '*.png'))[0])
    m.to(m.new('ShaderNodeTexCoord').outputs['UV'], n.inputs[0])
    pores = m.noise(m.at('Object', 1.0), 900, 4, 0.6)
    fine = m.noise(m.at('Object', 1.0), 160, 6, 0.6)
    colour = m.mix(1.0, n.outputs[0], (1.04, 0.97, 0.93), 'MULTIPLY')
    m.stuff(colour, m.ramp(fine, 0.3, 0.7, 0.42, 0.58), bump=m.math('ADD', m.math('MULTIPLY', pores, 0.6), m.math('MULTIPLY', fine, 0.4)), depth=0.00025,
            Subsurface_Weight=0.35, Subsurface_Radius=(1.0, 0.35, 0.18), Subsurface_Scale=0.006, Specular_IOR_Level=0.5)
    return m.mat


def cloth_mat(name, folder, colour=None, rough=0.82, sheen=0.4, alpha=False, tint=None):
    """A garment's own print, or a colour of its own with the print's seams kept as its relief."""
    m = kit.Mat(name)
    files = glob.glob(os.path.join(folder, '*diffuse*.png')) or [f for f in glob.glob(os.path.join(folder, '*.png')) if 'normal' not in f and '_ao' not in f]
    n = m.new('ShaderNodeTexImage')
    n.image = tex(files[0])
    uv = m.new('ShaderNodeTexCoord').outputs['UV']
    m.to(uv, n.inputs[0])
    weave = m.noise(m.at('UV', (300, 300, 1)), 4, 3, 0.5)
    if colour is None:
        c = n.outputs[0]
        if tint:
            c = m.mix(1.0, c, tint, 'MULTIPLY')
        b = m.stuff(c, rough, bump=weave, depth=0.0006, Sheen_Weight=sheen, Sheen_Roughness=0.5)
    else:
        lum = m.new('ShaderNodeRGBToBW')
        m.to(n.outputs[0], lum.inputs[0])
        b = m.stuff(colour, rough, bump=m.math('ADD', m.math('MULTIPLY', lum.outputs[0], 3.0), m.math('MULTIPLY', weave, 0.3)), depth=0.002, Sheen_Weight=sheen, Sheen_Roughness=0.5)
    normal = glob.glob(os.path.join(folder, '*normal*.png'))
    if normal and colour is None:
        nm = m.new('ShaderNodeTexImage')
        nm.image = tex(normal[0], False)
        m.to(uv, nm.inputs[0])
        nn = m.new('ShaderNodeNormalMap')
        m.to(nm.outputs[0], nn.inputs['Color'])
        m.to(nn.outputs[0], b.inputs['Normal'])
    if alpha:
        m.to(n.outputs[1], b.inputs['Alpha'])
    return m.mat


def hair_mat(name, folder, tint=(1, 1, 1)):
    m = kit.Mat(name)
    n = m.new('ShaderNodeTexImage')
    n.image = tex([f for f in glob.glob(os.path.join(folder, '*.png')) if 'normal' not in f][0])
    m.to(m.new('ShaderNodeTexCoord').outputs['UV'], n.inputs[0])
    b = m.stuff(m.mix(1.0, n.outputs[0], tint, 'MULTIPLY'), 0.42, Coat_Weight=0.0, Sheen_Weight=0.3, Specular_IOR_Level=0.55)
    m.to(n.outputs[1], b.inputs['Alpha'])
    return m.mat


def eye_mat(name):
    m = kit.Mat(name)
    n = m.new('ShaderNodeTexImage')
    n.image = tex(os.path.join(kit.ASSETS, 'mh', 'eyes', 'materials', 'brown_eye.png'))
    m.to(m.new('ShaderNodeTexCoord').outputs['UV'], n.inputs[0])
    m.stuff(n.outputs[0], 0.35, Coat_Weight=1.0, Coat_Roughness=0.02, Subsurface_Weight=0.2, Subsurface_Scale=0.002)
    return m.mat


# A person.

class Person:
    """A grown-up: MakeHuman's body of these shapes, its skin, eyes, brows, lashes, hair and clothes (MakeHuman's own, fitted as
    MakeHuman fits them). Pose it by its bones (self.b.turn, or the short hands below), then make() it."""

    def __init__(self, shapes, skin='middleage_caucasian_male', clothes=('male_casualsuit03', 'shoes01'), hair='short02', brows='eyebrow001',
                 lashes='eyelashes01', hair_tint=(1, 1, 1)):
        self.b = kit.Body(shapes)
        self.skin, self.clothes, self.hair, self.brows, self.lashes, self.hair_tint = skin, list(clothes), hair, brows, lashes, hair_tint
        names = list(self.b.bones)
        self.names = names
        W = np.zeros((len(self.b.v), len(names)))
        for j, k in enumerate(names):
            if k in self.b.weights:
                i, w = self.b.weights[k]
                W[i, j] += w
        self.W = W
        self.mats = {}

    # Poses, by where a bone points, in the body's own room: +x its left, -y its front, +z up.
    def _mats(self):
        b, full = self.b, {}

        def of(bone):
            if bone in full:
                return full[bone]
            parent, head, _ = b.bones[bone]
            up = of(parent) if parent else Matrix()
            h = Vector(head)
            full[bone] = up @ Matrix.Translation(h) @ b.moves.get(bone, Matrix()) @ Matrix.Translation(-h)
            return full[bone]
        for k in b.bones:
            of(k)
        return full

    def aim(self, bone, d):
        """Turn a bone so it points along d (its children go with it)."""
        b = self.b
        full = self._mats()
        parent, h, t = b.bones[bone]
        P = full[parent].to_3x3() if parent else Matrix.Identity(3)
        rest = Vector(t - h).normalized()
        M = b.moves.get(bone, Matrix())
        cur = M.to_3x3() @ rest
        want = (P.inverted() @ Vector(d)).normalized()
        q = cur.rotation_difference(want)
        b.moves[bone] = q.to_matrix().to_4x4() @ M

    def limb(self, side, upper, lower=None, kind='arm'):
        """An arm (or a leg) by where its upper and its lower part point."""
        a, c = ('upperarm01', 'lowerarm01') if kind == 'arm' else ('upperleg01', 'lowerleg01')
        self.aim(a + '.' + side, upper)
        if lower is not None:
            self.aim(c + '.' + side, lower)

    def reach(self, side, target, at=(0, 0, 0), turn=0.0, size=1.0, pole=(0, 0.3, -1), kind='arm'):
        """Put a hand (or foot) at `target` in the room, the body to be stood at `at` turned `turn` (as make() will be told)."""
        M = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(size, 4)
        t = np.array(M.inverted() @ Vector(target))
        a, c, e = ('upperarm01', 'lowerarm01', 'wrist') if kind == 'arm' else ('upperleg01', 'lowerleg01', 'foot')
        b = self.b
        full = self._mats()
        S = np.array(full[a + '.' + side] @ Vector(b.bones[a + '.' + side][1]))
        l1 = np.linalg.norm(b.bones[c + '.' + side][1] - b.bones[a + '.' + side][1])
        l2 = np.linalg.norm(b.bones[e + '.' + side][1] - b.bones[c + '.' + side][1])
        d = t - S
        dist = min(np.linalg.norm(d), (l1 + l2) * 0.999)
        u = d / np.linalg.norm(d)
        pl = np.array(pole, float)
        pl = pl - u * (pl @ u)
        pl /= max(np.linalg.norm(pl), 1e-6)
        x = (l1 ** 2 - l2 ** 2 + dist ** 2) / (2 * dist)
        y = math.sqrt(max(l1 ** 2 - x ** 2, 0))
        E = S + u * x + pl * y
        T = S + u * dist
        self.limb(side, tuple(E - S), tuple(T - E), kind)

    # Poses, by what a body does (degrees).
    def arm(self, side, up=0, forward=0, twist=0, elbow=0, elbow_axis=None):
        """`up`: out to the side and up (0: as it hangs in the rest pose); `forward`: to the front; `elbow`: bent."""
        s = 1 if side == 'L' else -1
        if up:
            self.b.turn('upperarm01.' + side, (0, 1, 0), -up * s)
        if forward:
            self.b.turn('upperarm01.' + side, (1, 0, 0), -forward)
        if twist:
            self.b.turn('upperarm01.' + side, 'along', twist * s)
        if elbow:
            self.b.turn('lowerarm01.' + side, elbow_axis or (1, 0, 0), -elbow)

    def leg(self, side, forward=0, out=0, knee=0):
        s = 1 if side == 'L' else -1
        if forward:
            self.b.turn('upperleg01.' + side, (1, 0, 0), -forward)
        if out:
            self.b.turn('upperleg01.' + side, (0, 1, 0), -out * s)
        if knee:
            self.b.turn('lowerleg01.' + side, (1, 0, 0), knee)

    def look(self, down=0, turn=0, tilt=0):
        for k, f in (('neck01', 0.4), ('head', 0.6)):
            if down:
                self.b.turn(k, (1, 0, 0), down * f)
            if turn:
                self.b.turn(k, (0, 0, 1), turn * f)
            if tilt:
                self.b.turn(k, (0, 1, 0), tilt * f)

    def bend(self, forward=0, turn=0, side=0):
        for k in ('spine01', 'spine02', 'spine03', 'spine04'):
            if forward:
                self.b.turn(k, (1, 0, 0), forward / 4)
            if turn:
                self.b.turn(k, (0, 0, 1), turn / 4)
            if side:
                self.b.turn(k, (0, 1, 0), side / 4)

    def fist(self, side, much=1.0):
        b = self.b
        w, i, l = (b.bones[k + '.' + side][1] for k in ('wrist', 'finger2-1', 'finger5-1'))
        across = (l - i) / np.linalg.norm(l - i)
        s = 1 if side == 'L' else -1
        for f in range(2, 6):
            for k, d in ((1, 40), (2, 70), (3, 45)):
                b.turn(f'finger{f}-{k}.{side}', tuple(across), -s * d * much)

    def spread(self, side, much=1.0):
        b = self.b
        w, i, l = (b.bones[k + '.' + side][1] for k in ('wrist', 'finger2-1', 'finger5-1'))
        across = (l - i) / np.linalg.norm(l - i)
        along = (i + l) / 2 - w
        along /= np.linalg.norm(along)
        palm = np.cross(along, across)
        s = 1 if side == 'L' else -1
        for f in range(2, 6):
            b.turn(f'finger{f}-1.{side}', tuple(palm), s * (f - 3.4) * 7 * much)
            for k, d in ((1, 6), (2, 10), (3, 8)):
                b.turn(f'finger{f}-{k}.{side}', tuple(across), -s * d * much)

    # Making it.
    def _skinned(self, co_rest, Wc):
        mats = np.stack([np.array(self.b.full.get(k, Matrix())) for k in self.names])
        hom = np.concatenate([co_rest, np.ones((len(co_rest), 1))], 1)
        out = np.zeros_like(co_rest)
        tot = Wc.sum(1)
        for j in np.nonzero(np.abs(Wc).sum(0) > 1e-6)[0]:
            w = Wc[:, j]
            ok = np.abs(w) > 1e-6
            out[ok] += (hom[ok] @ mats[j].T)[:, :3] * w[ok, None]
        good = np.abs(tot) > 1e-4
        out[good] /= tot[good, None]
        out[~good] = co_rest[~good]
        return out

    def fitted(self, clo):
        V = self.b.v
        sc = {}
        for ax, k in (('x', 0), ('y', 2), ('z', 1)):
            a, b, ref = clo['scale'][ax]
            sc[ax] = abs(V[a, k] - V[b, k]) * 10 / ref
        refs, w, off = clo['refs'], clo['w'], clo['off']
        co = (V[refs] * w[..., None]).sum(1)
        co += np.stack([off[:, 0] * sc['x'], -off[:, 2] * sc['z'], off[:, 1] * sc['y']], 1) * 0.1
        Wc = (self.W[refs] * w[..., None]).sum(1)
        return co, Wc

    def proxy(self, name, folder, file, mat, M, extra=None, sub=1):
        clo = read_mhclo(os.path.join(folder, file))
        verts, faces, uvs = read_obj(os.path.join(folder, clo['obj']))
        co, Wc = self.fitted(clo)
        if extra:
            co, Wc, faces, uvs = extra(co, Wc, faces, uvs)
        posed = self._skinned(co, Wc)
        posed = posed @ M[:3, :3].T + M[:3, 3]
        o = kit.mesh(name, posed, faces, mat, uv=np.array([c for u in uvs for c in u]))
        if sub:
            kit.finer(o, sub)
        self.delete |= clo['delete']
        return o

    def make(self, name='person', at=(0, 0, 0), turn=0.0, size=1.0, sub=2, mats=None, extra=None, skip=(), lean=None, pivot=1.0):
        """Everything, posed, then stood at `at` turned `turn` (radians about z) and scaled `size`. `mats`: garment -> material
        (in place of its own); `extra`: garment -> f(co, weights, faces, uvs) to change it before it is posed."""
        mats, extra = mats or {}, extra or {}
        posed = self.b.posed()
        M = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z')
        if lean is not None:
            # (Tipped about a point `pivot` up the body: thrown, falling, flying.)
            M = M @ Matrix.Translation((0, 0, pivot * size)) @ lean @ Matrix.Translation((0, 0, -pivot * size))
        M = np.array(M @ Matrix.Scale(size, 4))
        self.M = M
        self.posed_at = posed @ M[:3, :3].T + M[:3, 3]
        self.delete = set()
        objs = {}
        for c in self.clothes:
            folder = sys_('clothes', c)
            mat = mats.get(c) or cloth_mat(c, folder)
            objs[c] = self.proxy(name + ' ' + c, folder, c + '.mhclo', mat, M, extra.get(c), 1)
        if self.hair and 'hair' not in skip:
            folder = sys_('hair', self.hair)
            objs['hair'] = self.proxy(name + ' hair', folder, self.hair + '.mhclo', mats.get('hair') or hair_mat('hair', folder, self.hair_tint), M, None, 0)
        for kind, which in (('eyebrows', self.brows), ('eyelashes', self.lashes)):
            if which and kind not in skip:
                folder = sys_(kind, which)
                objs[kind] = self.proxy(name + ' ' + kind, folder, which + '.mhclo', mats.get(kind) or hair_mat(kind, folder, self.hair_tint if kind == 'eyebrows' else (0.5, 0.5, 0.5)), M, None, 0)
        if 'eyes' not in skip:
            folder = os.path.join(kit.ASSETS, 'mh', 'eyes', 'high-poly')
            objs['eyes'] = self.proxy(name + ' eyes', folder, 'high-poly.mhclo', mats.get('eyes') or eye_mat('eye'), M, None, 1)
        gone = np.zeros(len(self.b.v), bool)
        gone[list(i for i in self.delete if i < len(gone))] = True
        skin = mats.get('skin') or skin_mat('skin', self.skin)
        body = self.b.part(name, ['body'], skin, keep=lambda v: ~gone, at=self.posed_at)
        kit.finer(body, sub)
        objs['body'] = body
        self.objs = objs
        return objs

    def where(self, bone, at='head'):
        """Where a bone's head (or tail) is, posed and stood."""
        _, h, t = self.b.bones[bone]
        p = np.array(self.b.full[bone]) @ np.append(h if at == 'head' else t, 1)
        return p[:3] @ self.M[:3, :3].T + self.M[:3, 3]

    def mid_eyes(self):
        b = self.b
        idx = np.unique(np.concatenate([np.ravel(f) for k in ('helper-l-eye', 'helper-r-eye') for f in b.faces[k]]))
        return self.posed_at[idx].mean(0)


# The people of the cards.

MAN = {'macrodetails/caucasian-male-young': 0.6, 'macrodetails/caucasian-male-old': 0.2, 'macrodetails/universal-male-young-averagemuscle-averageweight': 0.6}
WOMAN = {'macrodetails/caucasian-female-young': 0.8, 'macrodetails/universal-female-young-averagemuscle-averageweight': 0.6}
SCIENTIST = {
    'macrodetails/caucasian-male-old': 0.55, 'macrodetails/caucasian-male-young': 0.45,
    'macrodetails/universal-male-old-averagemuscle-averageweight': 0.55,
    'head/head-rectangular': 0.3, 'chin/chin-prominent-incr': 0.3, 'nose/nose-scale-vert-incr': 0.3,
    'eyebrows/eyebrows-trans-down': 0.3,
}


def scientist(**kw):
    """The same man in all five paradoxes: in his fifties, grey at the temples, glasses, a white lab coat over a shirt and tie."""
    p = Person(SCIENTIST, skin='middleage_caucasian_male', clothes=('male_elegantsuit01', 'shoes04'), hair='short02', brows='eyebrow007', hair_tint=(0.36, 0.34, 0.33))
    return p


def coat_white():
    m = kit.Mat('lab coat')
    p = m.at('Object', 1.0)
    weave = m.noise(m.at('UV', (420, 420, 1)), 4, 3, 0.5)
    crease = m.noise(p, 9, 6, 0.6, 0.4)
    m.stuff((0.80, 0.81, 0.80), m.ramp(crease, 0.3, 0.7, 0.62, 0.78), bump=m.math('ADD', m.math('MULTIPLY', weave, 0.4), crease), depth=0.0012, Sheen_Weight=0.5,
            Sheen_Roughness=0.4, Subsurface_Weight=0.05, Subsurface_Scale=0.002)
    return m.mat


def make_scientist(p, name='scientist', at=(0, 0, 0), turn=0.0, size=1.0, coat=True, glasses=True, sub=2):
    """The suit's jacket made a lab coat: white, and let down to the knee."""
    folder = sys_('clothes', 'male_elegantsuit01')
    suit = cloth_mat('suit', folder)
    white = coat_white()

    def lab(co, Wc, faces, uvs):
        # Which faces are the jacket: in the print's upper half, and dark there.
        img = bpy.data.images.load(os.path.join(folder, 'male_elegantsuit01_diffuse.png'), check_existing=True)
        w, h = img.size
        px = np.empty(w * h * 4, np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(h, w, 4)
        c = np.array([np.mean(u, 0) for u in uvs])
        lum = px[np.clip((c[:, 1] * h).astype(int), 0, h - 1), np.clip((c[:, 0] * w).astype(int), 0, w - 1), :3].mean(1)
        armw = sum(Wc[:, p.names.index(f'{k}.{s}')] for k in ('upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist', 'shoulder01', 'clavicle') for s in 'LR')
        fa = np.array([armw[f].mean() for f in faces])
        jacket = ((c[:, 1] > 0.53) | (fa > 0.3)) & (lum < 0.55) & ~((c[:, 0] > 0.30) & (c[:, 0] < 0.40) & (c[:, 1] > 0.6))
        p._jacket = jacket
        # Its hem: the jacket's open edges low down, let down 0.42 m.
        jf = [faces[i] for i in np.nonzero(jacket)[0]]
        count = {}
        for f in jf:
            for a, b in zip(f, f[1:] + f[:1]):
                e = (min(a, b), max(a, b))
                count[e] = count.get(e, 0) + 1
        edges = [e for e, n in count.items() if n == 1]
        hip = co[np.unique(np.concatenate(jf))][:, 2]
        low = hip.min() + 0.06
        # (only the edges that run round, not the open front's own edges, which would hang down as flaps)
        hem = [e for e in edges if co[e[0], 2] < low and co[e[1], 2] < low
               and abs(co[e[0], 2] - co[e[1], 2]) < 0.5 * np.linalg.norm(co[e[0], :2] - co[e[1], :2])]
        # (the print's seams split the mesh's points: those in one place are one point here, so the hem hangs as one cloth)
        same = {}
        canon = {}
        for i in sorted(set(i for e in hem for i in e)):
            canon[i] = same.setdefault(tuple(np.round(co[i], 4)), i)
        hem = [(canon[a], canon[b]) for a, b in hem]
        vs = sorted(set(i for e in hem for i in e))
        if not vs:
            return co, Wc, faces, uvs
        rings = 7
        drop = 0.40
        centre = co[vs].mean(0)
        new = {}
        co = list(co)
        Wl = list(Wc)
        pel = np.zeros(Wc.shape[1])
        for k in ('pelvis.L', 'pelvis.R', 'spine05'):
            if k in p.names:
                pel[p.names.index(k)] = 1
        pel /= pel.sum()
        # It falls from the jacket's own hem onto a smooth oval round the hips, a little wider as it goes down.
        P = np.array([co[v] for v in vs])
        rx, ry = np.ptp(P[:, 0]) / 2 + 0.012, np.ptp(P[:, 1]) / 2 + 0.012
        zm = P[:, 2].mean()
        for v in vs:
            th = math.atan2((co[v][1] - centre[1]) / ry, (co[v][0] - centre[0]) / rx)
            for r in range(1, rings + 1):
                u = r / rings
                t = min(1.0, u * 2.5)
                wide = 1 + 0.10 * u ** 1.2
                oval = centre[:2] + np.array([rx * math.cos(th), ry * math.sin(th)]) * wide
                q = np.array([*(co[v][:2] * (1 - t) + oval * t), co[v][2] * (1 - t) + zm * t - drop * u])
                new[(v, r)] = len(co)
                co.append(q)
                Wl.append(Wc[v] * (1 - u) + pel * u)
        add_f, add_uv = [], []
        # (each strip wound the same way round, so the cloth faces out all round)
        def ccw(e):
            pa, pb = co[e[0]][:2] - centre[:2], co[e[1]][:2] - centre[:2]
            return e if pa[0] * pb[1] - pa[1] * pb[0] > 0 else (e[1], e[0])
        hem = [ccw(e) for e in hem]
        for a, b in hem:
            chain = [a] + [None] * rings
            for r in range(rings):
                a0 = a if r == 0 else new[(a, r)]
                b0 = b if r == 0 else new[(b, r)]
                a1, b1 = new[(a, r + 1)], new[(b, r + 1)]
                add_f.append([a0, b0, b1, a1])
                add_uv.append([(0.6, 0.7)] * 4)
        faces = list(faces) + add_f
        uvs = list(uvs) + add_uv
        p._jacket = np.concatenate([jacket, np.ones(len(add_f), bool)])
        return np.array(co), np.array(Wl), faces, uvs

    objs = p.make(name, at, turn, size, sub=sub, extra={'male_elegantsuit01': lab if coat else None}, mats={'male_elegantsuit01': suit})
    o = objs['male_elegantsuit01']
    if coat:
        o.data.materials.append(white)
        idx = np.zeros(len(o.data.polygons), np.int32)
        idx[p._jacket[:len(idx)]] = 1
        # (the let-down hem's faces, known by the one place in the print they all take)
        uv = np.empty(len(o.data.loops) * 2)
        o.data.uv_layers.active.data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        st = np.empty(len(o.data.polygons), np.int32)
        o.data.polygons.foreach_get('loop_start', st)
        idx[np.abs(uv[st] - (0.6, 0.7)).sum(1) < 1e-4] = 1
        o.data.polygons.foreach_set('material_index', idx)
        # (the let-down hem's new faces smooth, as the rest is)
        o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
        th = o.modifiers.new('thick', 'SOLIDIFY')
        th.thickness, th.offset = 0.004, 1
        o.modifiers.move(len(o.modifiers) - 1, 0)
    if glasses:
        objs['glasses'] = spectacles(p)
    return objs


def spectacles(p):
    """Round glasses (Poly Haven's), set on the nose."""
    got = model('round_spectacles')
    eyes = p.mid_eyes()
    head = p.b.full['head']
    R = np.array(head)[:3, :3]
    M3 = p.M[:3, :3]
    root = bpy.data.objects.new('glasses', None)
    bpy.context.scene.collection.objects.link(root)
    meshes = [o for o in got if o.type == 'MESH']
    lo = np.min([np.array(o.matrix_world) @ np.append(np.array(c.co), 1) for o in meshes for c in o.data.vertices], 0)[:3]
    hi = np.max([np.array(o.matrix_world) @ np.append(np.array(c.co), 1) for o in meshes for c in o.data.vertices], 0)[:3]
    width = (hi - lo)[0]
    for o in got:
        if o.parent is None:
            o.parent = root
    # (As they lie in their file: across x, looking down -y, their bridge at their top front.)
    mid = (lo + hi) / 2
    front = np.array([mid[0], lo[1], hi[2] - (hi[2] - lo[2]) * 0.35])
    scale = 0.142 / width * np.cbrt(abs(np.linalg.det(M3)))
    rot = Matrix(M3 @ R / np.cbrt(abs(np.linalg.det(M3))))
    root.matrix_world = Matrix.Translation(eyes + (M3 @ R @ np.array([0, -0.026, 0.004]))) @ rot.to_4x4() @ Matrix.Scale(scale, 4) @ Matrix.Translation(-front)
    return root


# Poly Haven's models.

def model(pid, pick=None):
    path = os.path.join(kit.ASSETS, 'ph', 'model', pid, pid + '.blend')
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.objects = [n for n in src.objects if pick is None or pick(n)]
    out = []
    for o in dst.objects:
        if o is None:
            continue
        bpy.context.scene.collection.objects.link(o)
        out.append(o)
    folder = os.path.join(kit.ASSETS, 'ph', 'model', pid)
    for im in bpy.data.images:
        if im.filepath and not os.path.exists(bpy.path.abspath(im.filepath)):
            name = os.path.basename(im.filepath.replace('\\', '/'))
            for f in glob.glob(os.path.join(folder, '**', name), recursive=True):
                im.filepath = f
                break
    bpy.context.view_layer.update()
    return out


def place(objs, M):
    """Move a model's top things (and so all of it) by M."""
    for o in objs:
        if o.parent is None:
            o.matrix_world = Matrix(M) @ o.matrix_world


# Playing cards, from the game's own prints.

_inks = {}


def print_mat(name):
    if name in _inks:
        return _inks[name]
    folder = os.path.join(kit.ASSETS, 'prints')
    c = kit.Mat('print ' + name)
    n = c.new('ShaderNodeTexImage')
    n.image = bpy.data.images.load(os.path.join(folder, name + '.png'), check_existing=True)
    n.extension = 'EXTEND'
    c.to(c.new('ShaderNodeTexCoord').outputs['UV'], n.inputs[0])
    b = c.stuff(n.outputs[0], 0.34, bump=c.noise(c.at('UV', (40, 56, 1)), 9, 4), depth=0.0003, Coat_Weight=0.3, Coat_Roughness=0.2)
    c.to(n.outputs[1], b.inputs['Alpha'])
    _inks[name] = c.mat
    return c.mat


def faces_():
    folder = os.path.join(kit.ASSETS, 'prints')
    return sorted(os.path.basename(f)[:-4] for f in glob.glob(os.path.join(folder, '*.png')) if 'back' not in f)


def card(face, bend=0.0, cup=0.0, size=1.0, front=None, back=None, name='card'):
    """A playing card 0.18 by 0.251 (times size), lying in xy, its face up +z."""
    grid = (14, 20)
    w, h = 0.180 * size, 0.251 * size
    u, v = np.meshgrid(np.linspace(0, 1, grid[0]), np.linspace(0, 1, grid[1]))
    cx, cy = (u - 0.5) * w, (v - 0.5) * h
    cz = bend * ((cy / h) ** 2) * h + cup * (cx / w) * (cy / h) * h
    i = np.arange(grid[0] * grid[1]).reshape(grid[1], grid[0])
    f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    uv = np.stack([u, v], -1).reshape(-1, 2)
    co = np.stack([cx, cy, cz], -1).reshape(-1, 3)
    n = len(co)
    both = np.concatenate([co, co - [0, 0, 0.0007 * size]])
    ff = np.concatenate([f, f[:, ::-1] + n])
    uvb = np.concatenate([uv, np.stack([1 - uv[:, 0], uv[:, 1]], 1)])
    o = kit.mesh(name, both, ff, front or print_mat(face), uv=uvb[ff].reshape(-1, 2))
    o.data.materials.append(back or print_mat('back'))
    at = np.zeros(len(ff), np.int32)
    at[len(f):] = 1
    o.data.polygons.foreach_set('material_index', at)
    return o


def aim(o, at, normal, up=(0, 0, 1), spin=0.0):
    """Stand a card at `at`, its face looking along `normal`."""
    n = Vector(normal).normalized()
    q = n.to_track_quat('Z', 'Y' if abs(n.dot(Vector(up))) < 0.95 else 'X')
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = q @ Matrix.Rotation(spin, 4, 'Z').to_quaternion()
    o.location = at
    return o


# Lightning, fire and air.

def unseen(o):
    """A lamp that lights but is not itself seen."""
    o.visible_camera = False
    o.visible_glossy = False
    o.visible_transmission = False
    return o


def glow(name, colour, strength):
    m = kit.Mat(name)
    m.stuff((0, 0, 0), 1, emit=colour, strength=strength)
    return m.mat


def lightning(a, b, wide, jag, seed, mat, deep=0, branches=3, reach=0.30, levels=6):
    g = np.random.default_rng(seed)
    pts = [np.array(a, float), np.array(b, float)]
    size = np.linalg.norm(pts[1] - pts[0]) * jag
    for _ in range(levels):
        new = [pts[0]]
        for u, v in zip(pts, pts[1:]):
            new += [(u + v) / 2 + g.normal(0, size, 3), v]
        pts, size = new, size * 0.52
    cu = bpy.data.curves.new('bolt', 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', wide, 2
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for i, v in enumerate(pts):
        sp.points[i].co = (*v, 1)
        sp.points[i].radius = 1 - 0.6 * i / len(pts)
    o = bpy.data.objects.new('bolt', cu)
    bpy.context.scene.collection.objects.link(o)
    cu.materials.append(mat)
    if deep < 2 and branches:
        for k in g.integers(8, len(pts) - 8, max(1, branches - deep)):
            d = (pts[k + 4] - pts[k - 4])
            way = d / np.linalg.norm(d) + g.normal(0, 0.6, 3)
            lightning(pts[k], pts[k] + way * np.linalg.norm(np.array(b) - a) * reach, wide * 0.45, jag, seed * 7 + int(k), mat, deep + 1, branches, reach, levels)
    return pts


def box(name, at, scale):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.object
    o.name, o.scale = name, scale
    return o


def haze(at, scale, density=0.03, colour=(0.7, 0.75, 0.8), forward=0.4, lumps=0.0, size=2.0):
    o = box('haze', at, scale)
    g = kit.Mat('haze')
    if lumps:
        gp = g.new('ShaderNodeNewGeometry').outputs['Position']
        d = g.math('ADD', density, g.math('MULTIPLY', g.ramp(g.noise(gp, size, 8, 0.6, 0.6), 0.45, 0.8), lumps))
    else:
        d = density
    g.air(d, colour, forward)
    o.data.materials.append(g.mat)
    return o


def specks(n, lo, hi, colour, strength, size=(0.0012, 0.004), seed=0, name='speck', stretch=(1, 3)):
    rng = np.random.default_rng(seed)
    e = kit.Mat(name)
    e.stuff((0.02, 0.02, 0.02), 1.0, emit=colour, strength=e.math('MULTIPLY', e.math('POWER', e.new('ShaderNodeObjectInfo').outputs['Random'], 3), strength))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1)
    one = bpy.context.object
    one.data.materials.append(e.mat)
    one.hide_render = True
    for i in range(n):
        o = bpy.data.objects.new(name, one.data)
        bpy.context.scene.collection.objects.link(o)
        o.location = rng.uniform(lo, hi)
        s = size[0] + size[1] * rng.random() ** 4
        o.scale = (s, s, s * rng.uniform(*stretch))
        o.rotation_euler = rng.normal(0, 1, 3)


def font(bold=True, serif=True):
    # (Liberation Serif, SIL Open Font License: kit.ASSETS/fonts.)
    for path in (os.path.join(__import__('kit').ASSETS, 'fonts', 'LiberationSerif-Bold.ttf') if bold else os.path.join(__import__('kit').ASSETS, 'fonts', 'LiberationSerif-Regular.ttf'),):
        if os.path.exists(path):
            return bpy.data.fonts.load(path, check_existing=True)
    return None


def text(body, size, mat, at=(0, 0, 0), rot=(math.pi / 2, 0, 0), extrude=0.0, bevel=0.0, f=None, align='CENTER'):
    cu = bpy.data.curves.new('text', 'FONT')
    cu.body, cu.size, cu.extrude, cu.bevel_depth, cu.align_x, cu.align_y = body, size, extrude, bevel, align, 'CENTER'
    if f:
        cu.font = f
    o = bpy.data.objects.new('text', cu)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler = at, rot
    cu.materials.append(mat)
    return o


# Ice.

def ice_mat(name='ice', cloud=0.25, tint=(0.80, 0.92, 1.0), cracks=1.0, scale=1.0):
    """Clear ice, milky in places, with a few great fractures in it and fine ones."""
    m = kit.Mat(name)
    p = m.at('Object', scale)
    big = m.crack(p, 1.6, 1.0)
    fine = m.crack(p, 9, 1.0)
    frost = m.noise(p, 5, 8, 0.65, 0.5)
    lines = m.math('ADD', m.ramp(big, 0.006, 0.0), m.math('MULTIPLY', m.ramp(fine, 0.004, 0.0), m.ramp(m.noise(p, 2.5, 3), 0.55, 0.7)))
    milky = m.math('ADD', m.math('MULTIPLY', m.ramp(frost, 0.5, 0.8), cloud), m.math('MULTIPLY', lines, 0.7 * cracks))
    m.stuff(m.mix(milky, tint, (0.95, 0.98, 1.0)), m.math('ADD', 0.01, m.math('MULTIPLY', milky, 0.3)), bump=m.math('ADD', m.math('MULTIPLY', lines, 0.4 * cracks), m.math('MULTIPLY', frost, 0.5)),
            depth=0.003, Transmission_Weight=m.math('SUBTRACT', 1.0, m.math('MULTIPLY', milky, 0.85)), IOR=1.31)
    return m.mat


def ice_block(name, at, size, mat, seed=0, chip=0.035, turn=0.0):
    """A rough block of ice: a box with its corners worn and chipped."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0))
    o = bpy.context.object
    o.name = name
    kit.finer(o, 6, True)
    kit.applied(o)
    co, _ = kit.points(o)
    rng = np.random.default_rng(seed)
    # (Rounded a little, then cut by planes: as ice is when it has been cut and has melted some.)
    r = np.abs(co).max(1, keepdims=True)
    co = co / np.maximum(r, 1e-6) * 0.5
    sq = co * 0.85 + co / np.maximum(np.linalg.norm(co, axis=1, keepdims=True), 1e-6) * 0.5 * 0.15
    co = sq * np.array(size)
    cut = np.zeros(len(co))
    for _ in range(14):
        d = rng.normal(size=3)
        d /= np.linalg.norm(d)
        lim = (np.abs(d) * np.array(size) / 2).sum() - rng.uniform(0.02, 0.12)
        over = co @ d - lim
        co -= np.maximum(over, 0)[:, None] * d
    co += (kit.fbm(co * 3 + seed, seed, 4)[:, None] - 0.5) * chip * np.array([1, 1, 1])
    kit.put(o, co)
    o.location = at
    o.rotation_euler = (0, 0, turn)
    o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
    o.data.materials.append(mat)
    return o


def spikes(centre, n, reach, mat, seed=0, height=(0.2, 0.8), thick=(0.04, 0.12), tilt=(0.4, 1.2), ring=(0.3, 1.0)):
    """Spikes of ice bursting out of the ground round `centre`."""
    rng = np.random.default_rng(seed)
    out = []
    for i in range(n):
        a = rng.uniform(0, 2 * math.pi)
        d = rng.uniform(*ring) * reach
        h = rng.uniform(*height)
        t = rng.uniform(*thick)
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=t, radius2=0.0, depth=h, location=(0, 0, h / 2))
        o = bpy.context.object
        co, _ = kit.points(o)
        co[:, 2] += h / 2
        co[:, :2] *= (1 + 0.25 * rng.normal(size=(1, 2)))
        kit.put(o, co)
        o.data.polygons.foreach_set('use_smooth', np.zeros(len(o.data.polygons), bool))
        lean = rng.uniform(*tilt)
        o.rotation_euler = (0, lean, a)
        o.location = (centre[0] + math.cos(a) * d, centre[1] + math.sin(a) * d, centre[2] - 0.03)
        o.rotation_mode = 'XYZ'
        M = Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(lean, 4, 'Y')
        o.matrix_world = Matrix.Translation(o.location) @ M
        o.data.materials.append(mat)
        o.visible_shadow = False
        out.append(o)
    return out


def frozen(p, mat, seed=0, margin=(0.12, 0.12, 0.08)):
    """A block of ice round a made person, as big as it must be."""
    co = p.posed_at
    lo, hi = co.min(0) - np.array(margin), co.max(0) + np.array(margin)
    lo[2] = co[:, 2].min() - 0.02
    size = hi - lo
    o = ice_block('ice', tuple((lo + hi) / 2), tuple(size), mat, seed)
    # (Ice lets the light through to what is in it: Cycles cannot follow it there through the glass, so it casts no shadow.)
    o.visible_shadow = False
    return o


def rime(objs, much=0.55, scale=110.0):
    """Frost laid over things as they are: each of their materials mixed with white rime where a noise says."""
    done = {}
    for o in objs:
        for i, mat in enumerate(o.data.materials):
            if mat is None:
                continue
            if mat.name not in done:
                new = mat.copy()
                t = new.node_tree
                out = [n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'][0]
                link = out.inputs['Surface'].links[0]
                src = link.from_socket
                fr = t.nodes.new('ShaderNodeBsdfPrincipled')
                fr.inputs['Base Color'].default_value = (0.82, 0.90, 1.0, 1)
                fr.inputs['Roughness'].default_value = 0.6
                fr.inputs['Subsurface Weight'].default_value = 0.3
                tc = t.nodes.new('ShaderNodeTexCoord')
                nz = t.nodes.new('ShaderNodeTexNoise')
                nz.inputs['Scale'].default_value, nz.inputs['Detail'].default_value = scale, 8
                t.links.new(tc.outputs['Object'], nz.inputs['Vector'])
                mr = t.nodes.new('ShaderNodeMapRange')
                mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = 0.30, 0.80
                mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = much * 0.35, much
                t.links.new(nz.outputs[0], mr.inputs['Value'])
                bump = t.nodes.new('ShaderNodeBump')
                bump.inputs['Distance'].default_value = 0.002
                t.links.new(nz.outputs[0], bump.inputs['Height'])
                t.links.new(bump.outputs[0], fr.inputs['Normal'])
                mix = t.nodes.new('ShaderNodeMixShader')
                t.links.new(mr.outputs[0], mix.inputs[0])
                t.links.new(src, mix.inputs[1])
                t.links.new(fr.outputs[0], mix.inputs[2])
                t.links.new(mix.outputs[0], out.inputs['Surface'])
                done[mat.name] = new
            o.data.materials[i] = done[mat.name]


def frost_skin(name='frozen skin'):
    """Skin gone white and blue with frost."""
    m = kit.Mat(name)
    p = m.at()
    rime = m.noise(p, 60, 8, 0.65)
    m.stuff(m.mix(m.ramp(rime, 0.4, 0.7), (0.42, 0.52, 0.62), (0.85, 0.92, 1.0)), m.ramp(rime, 0.3, 0.7, 0.3, 0.7), bump=rime, depth=0.002, Subsurface_Weight=0.3, Subsurface_Radius=(0.5, 0.7, 1.0), Subsurface_Scale=0.01)
    return m.mat


# Robes.

def robe_mat(name='robe', colour=(0.02, 0.022, 0.03), sheen=0.6):
    m = kit.Mat(name)
    threads = m.scan('rough_linen', 'disp', m.at('Object', 6.0))
    folds = m.noise(m.at(), 7, 6, 0.6, 0.5)
    m.stuff(m.mix(m.ramp(folds, 0.3, 0.7), colour, tuple(c * 1.8 for c in colour)), m.ramp(folds, 0.3, 0.7, 0.62, 0.85), bump=m.math('ADD', threads, m.math('MULTIPLY', folds, 0.5)), depth=0.004,
            Sheen_Weight=sheen, Sheen_Roughness=0.35)
    return m.mat


def robe(p, mat, name='robe', hood=True, hem=0.02, loose=0.05, flare=0.45, deep=0.11, wide=0.06):
    """A hooded robe over a posed person: the body itself let out (the arms as sleeves, wider to the wrist), a skirt to the
    ground from the hips, and a hood round the head. Make the person (p.make) first; its body is what it is cut from."""
    b = p.b
    V = b.v
    posed = p.posed_at
    W = p.W
    names = p.names
    ix = lambda k: names.index(k)

    def weight_of(keys):
        return sum(W[:, ix(k)] for k in keys if k in names)
    arms = weight_of([f'{k}.{s}' for k in ('upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'shoulder01', 'clavicle') for s in 'LR'])
    hands = weight_of([f'{k}.{s}' for k in ('wrist',) + tuple(f'finger{f}-{j}' for f in range(1, 6) for j in (1, 2, 3)) + tuple(f'metacarpal{f}' for f in range(1, 5)) for s in 'LR'])
    head = weight_of(['head', 'neck02', 'neck03', 'jaw'] + [n for n in names if any(n.startswith(k) for k in ('oculi', 'oris', 'levator', 'orbicularis', 'risorius', 'temporalis', 'tongue', 'eye', 'special', 'jaw'))])
    legs = weight_of([f'{k}.{s}' for k in ('upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot') + tuple(f'toe{t}-{j}' for t in range(1, 6) for j in (1, 2, 3)) for s in 'LR'])
    waist = V[:, 2] > 0.98
    # The upper part: the body let out, but not its hands, head or what is below the hips.
    keep = (hands < 0.3) & (head < 0.5) & waist
    face_ok = lambda v: keep
    top = b.part(name + ' top', ['body'], mat, keep=lambda v: keep, at=posed)
    kit.finer(top, 1)
    kit.applied(top)
    co, no = kit.points(top)
    # (How far down the arm: sleeves widen to the wrist.)
    used = b.used
    a = arms[used]
    cuff = np.zeros(len(used))
    for s in 'LR':
        e = W[used, ix('lowerarm01.' + s)] + W[used, ix('lowerarm02.' + s)]
        cuff = np.maximum(cuff, e)
    n0 = len(used)
    grow = loose + 0.045 * np.clip(cuff, 0, 1) ** 1.5
    # (the subdivision added points: give them the nearest original's growth)
    co2, no2 = co, no
    if len(co) != n0:
        from mathutils.kdtree import KDTree
        t = KDTree(n0)
        for i, v in enumerate(posed[used]):
            t.insert(v, i)
        t.balance()
        g = np.array([grow[t.find(v)[1]] for v in co])
    else:
        g = grow
    co = co + no * g[:, None] * (1 + 0.5 * (kit.fbm(co * 9, 3, 3)[:, None] - 0.5))
    kit.put(top, co)
    sol = top.modifiers.new('thick', 'SOLIDIFY')
    sol.thickness, sol.offset = 0.008, -1
    kit.finer(top, 1)
    out = [top]
    # The skirt: from round the hips to the ground, falling in folds.
    hipz = (p.where('upperleg01.L') + p.where('upperleg01.R')) / 2
    pel = p.where('spine05')
    ring_pts = posed[(np.abs(V[:, 2] - 1.0) < 0.012) & (W[:, ix('spine05')] + W[:, ix('pelvis.L')] + W[:, ix('pelvis.R')] + W[:, ix('spine04')] > 0.3)]
    c = ring_pts.mean(0) if len(ring_pts) else pel
    rx = np.ptp(ring_pts[:, 0]) / 2 + wide if len(ring_pts) else 0.2
    ry = np.ptp(ring_pts[:, 1]) / 2 + wide if len(ring_pts) else 0.14
    ground = p.posed_at[:, 2].min() + hem
    k, rings = 96, 40
    verts = []
    for j in range(rings + 1):
        u = j / rings
        z = c[2] + 0.02 - (c[2] + 0.02 - ground) * u
        ang = np.arange(k) / k * 2 * math.pi
        fold = 1 + 0.10 * u * np.sin(ang * 9 + 1.3 * np.sin(ang * 3)) + 0.05 * u * np.sin(ang * 17)
        r = (1 + flare * u ** 1.4) * fold
        verts += list(np.stack([c[0] + np.cos(ang) * rx * r, c[1] + np.sin(ang) * ry * r * 1.15, np.full(k, z)], 1))
    faces = [(j * k + i, j * k + (i + 1) % k, (j + 1) * k + (i + 1) % k, (j + 1) * k + i) for j in range(rings) for i in range(k)]
    sk = kit.mesh(name + ' skirt', verts, faces, mat)
    s2 = sk.modifiers.new('thick', 'SOLIDIFY')
    s2.thickness = 0.006
    kit.finer(sk, 1)
    out.append(sk)
    if hood:
        # The hood: a shell round the back and top of the head, open at the face, its edge falling to the shoulders.
        hd = p.where('head')
        R = np.array(b.full['head'])[:3, :3]
        M3 = p.M[:3, :3] / np.cbrt(abs(np.linalg.det(p.M[:3, :3])))
        Rw = M3 @ R
        eyes = p.mid_eyes()
        centre = eyes + Rw @ np.array([0, 0.05, 0.03])
        nu, nv = 64, 48
        hv = []
        for j in range(nv + 1):
            th = j / nv * math.pi * 0.98
            for i in range(nu):
                ph = i / nu * 2 * math.pi
                # sphere about centre, x across, y back (+y), z up
                d = np.array([math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th)])
                rad = np.array([0.125, 0.15, 0.15]) * (1 + 0.04 * math.sin(ph * 5 + th * 3))
                q = d * rad
                # the hood's point at the top-back, and its fall to the shoulders
                q[1] += 0.04 * max(0, d[2]) * max(0, d[1] + 0.3)
                q[2] += -0.10 * max(0, -d[2]) ** 1.5 + 0.02 * max(0, d[2]) ** 4
                if d[2] < 0:
                    q[0] *= 1 + 0.9 * (-d[2]) ** 1.5
                    q[1] *= 1 + 0.5 * (-d[2]) ** 1.5
                hv.append(centre + Rw @ q)
        hv = np.array(hv)
        hf = []
        for j in range(nv):
            for i in range(nu):
                ph = (i + 0.5) / nu * 2 * math.pi
                th = (j + 0.5) / nv * math.pi
                d = np.array([math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th)])
                # open at the face: what looks forward (-y) and not too high
                if d[1] < -0.30 and d[2] < 0.80 - 0.4 * deep:
                    continue
                hf.append((j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i))
        ho = kit.mesh(name + ' hood', hv, hf, mat)
        s3 = ho.modifiers.new('thick', 'SOLIDIFY')
        s3.thickness = 0.008
        kit.finer(ho, 1)
        out.append(ho)
    return out


def burning_print(name, glow=(1.0, 0.35, 0.05)):
    """A card's print, its edges caught: charred, glowing, eaten away."""
    folder = os.path.join(kit.ASSETS, 'prints')
    c = kit.Mat('burning ' + name)
    n = c.new('ShaderNodeTexImage')
    n.image = bpy.data.images.load(os.path.join(folder, name + '.png'), check_existing=True)
    n.extension = 'EXTEND'
    uv = c.new('ShaderNodeTexCoord').outputs['UV']
    c.to(uv, n.inputs[0])
    sep = c.new('ShaderNodeSeparateXYZ')
    c.to(uv, sep.inputs[0])
    u, v = sep.outputs[0], sep.outputs[1]
    edge = c.math('MINIMUM', c.math('MINIMUM', u, c.math('SUBTRACT', 1.0, u)), c.math('MINIMUM', v, c.math('SUBTRACT', 1.0, v)))
    edge = c.math('ADD', edge, c.math('MULTIPLY', c.math('SUBTRACT', c.noise(c.at('UV', (3, 4, 1)), 4, 6, 0.6), 0.5), 0.22))
    char = c.ramp(edge, 0.16, 0.04)
    hot = c.math('MULTIPLY', c.ramp(edge, 0.08, 0.035), c.ramp(edge, 0.0, 0.035))
    colour = c.mix(char, n.outputs[0], (0.02, 0.015, 0.01))
    b = c.stuff(colour, 0.5, emit=glow, strength=c.math('MULTIPLY', hot, 30.0))
    c.to(c.math('MULTIPLY', n.outputs[1], c.ramp(edge, 0.0, 0.01)), b.inputs['Alpha'])
    return c.mat


def ghost_mat(name, colour, strength=6.0, rim=2.2):
    """A soul: light at its edges, all but clear through its middle."""
    m = kit.Mat(name)
    lw = m.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.35
    edge = m.math('POWER', lw.outputs['Facing'], rim)
    wisp = m.noise(m.at('Object', 1.0), 7, 8, 0.6, 0.8)
    e = m.math('MULTIPLY', m.math('ADD', 0.06, edge), m.ramp(wisp, 0.25, 0.75, 0.4, 1.2))
    em = m.new('ShaderNodeEmission')
    m.to(colour + (1,) if len(colour) == 3 else colour, em.inputs['Color'])
    m.to(m.math('MULTIPLY', e, strength), em.inputs['Strength'])
    tr = m.new('ShaderNodeBsdfTransparent')
    add = m.new('ShaderNodeAddShader')
    m.to(em.outputs[0], add.inputs[0]), m.to(tr.outputs[0], add.inputs[1])
    m.t.links.new(add.outputs[0], m.out.inputs['Surface'])
    return m.mat


def tube(name, path, radius, mat, sides=24, rings=200, attr=True):
    """A tube along a path (points, as a spline through them) as thick as radius(u)."""
    path = [np.array(p, float) for p in path]
    n = len(path) - 1

    def spline(u):
        x = min(u * n, n - 1e-6)
        i = int(x)
        t = x - i
        p = [path[max(0, min(n, i + k))] for k in (-1, 0, 1, 2)]
        return 0.5 * (2 * p[1] + (p[2] - p[0]) * t + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t ** 2 + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * t ** 3)
    pts = np.array([spline(i / (rings - 1)) for i in range(rings)])
    tan = np.gradient(pts, axis=0)
    tan /= np.linalg.norm(tan, axis=1)[:, None]
    side = np.cross(tan[0], [0.1, 0.2, 1.0])
    side /= np.linalg.norm(side)
    verts, along = [], []
    for i in range(rings):
        side = side - tan[i] * side.dot(tan[i])
        side /= np.linalg.norm(side)
        other = np.cross(tan[i], side)
        u = i / (rings - 1)
        a = np.arange(sides) / sides * 2 * math.pi
        r = radius(u)
        verts += list(pts[i] + (np.cos(a) * r)[:, None] * side + (np.sin(a) * r)[:, None] * other)
        along += [u] * sides
    faces = [(i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j) for i in range(rings - 1) for j in range(sides)]
    faces += [tuple(range(sides))[::-1], tuple(range((rings - 1) * sides, rings * sides))]
    return kit.mesh(name, verts, faces, mat, along=along + [])


def flame(at, size, colour_lo=(1, 0.12, 0.01), colour_hi=(1, 0.55, 0.12), strength=14.0, density=0.8, seed=0, name='flame'):
    """A fire as a volume: a box `size` (x, y, z) standing on `at`, its tongues licking up and thinning."""
    o = box(name, (at[0], at[1], at[2] + size[2] / 2), size)
    q = kit.Mat(name)
    op = q.new('ShaderNodeTexCoord').outputs['Object']
    sh = q.new('ShaderNodeMapping')
    q.to(op, sh.inputs[0])
    sh.inputs['Scale'].default_value = (1, 1, 0.45)
    sh.inputs['Location'].default_value = (seed * 3.1, seed * 1.7, 0)
    sep = q.new('ShaderNodeSeparateXYZ')
    q.to(op, sep.inputs[0])
    out = q.math('SQRT', q.math('ADD', q.math('POWER', q.math('MULTIPLY', sep.outputs[0], 2.0), 2), q.math('POWER', q.math('MULTIPLY', sep.outputs[1], 2.0), 2)))
    up = q.ramp(sep.outputs[2], -0.5, 0.5, 0.0, 1.0, 'LINEAR')
    shape = q.math('SUBTRACT', q.ramp(out, 1.0, 0.0, 0.0, 0.75), q.math('MULTIPLY', up, 0.62))
    body = q.math('MULTIPLY', q.ramp(q.math('ADD', q.noise(sh.outputs[0], 6, 10, 0.6, 1.5), shape), 0.78, 1.10), q.ramp(sep.outputs[2], -0.5, -0.42))
    q.air(q.math('MULTIPLY', body, density), (0.05, 0.04, 0.03), 0.2, q.mix(q.ramp(body, 0.0, 0.8), colour_lo, colour_hi), q.math('MULTIPLY', q.math('POWER', body, 1.5), strength))
    o.data.materials.append(q.mat)
    return o


# Impossible things: built so, and seen from just one way, they close up as they cannot.

def hull(name, pts, mat=None):
    import bmesh
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    for p in pts:
        bm.verts.new(tuple(p))
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if mat:
        me.materials.append(mat)
    return o


def cuboid(name, lo, hi, mat=None, bevel=0.0):
    lo, hi = np.array(lo, float), np.array(hi, float)
    pts = [(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
    o = hull(name, pts, mat)
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL')
        b.width, b.segments = bevel, 2
    return o


def swept(name, lo, hi, d, far=60.0):
    """A box drawn out along d (towards whoever looks along -d): what it hides, seen so."""
    lo, hi = np.array(lo, float), np.array(hi, float)
    pts = [np.array((x, y, z)) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
    d = np.array(d, float) / np.linalg.norm(d)
    return hull(name, pts + [p + d * far for p in pts] + [p - d * 0.002 for p in pts])


def cut(o, tools):
    """Take the tools away from o, and do away with them."""
    for t in tools:
        b = o.modifiers.new('cut', 'BOOLEAN')
        b.operation, b.solver, b.object = 'DIFFERENCE', 'EXACT', t
    kit.applied(o)
    for t in tools:
        bpy.data.objects.remove(t)
    return o


def penrose_stairs(mat, origin=(0, 0, 0), n1=8, n2=4, t=0.5, h=0.1, k=1.5, w=0.9, depth=0.9, name='stairs', gap=0.0):
    """Stairs that climb all the way round and come back to their foot, as seen along d = (1, 1, k). Returns (objects, d, steps):
    steps is each step's top middle, in order, as (point, way it goes)."""
    d = np.array([1, 1, k], float)
    d /= np.linalg.norm(d)
    N = 4 + 2 * n1 + 2 * n2
    H = N * h
    t3 = (n1 * t - H / k) / n2
    o = np.array(origin, float)
    boxes, steps = [], []
    z = 0.0
    j = 0

    def step(lo, hi, way):
        nonlocal j
        top = j * h
        g = gap / 2
        boxes.append((np.array([lo[0] + g, lo[1] + g, top - depth]) + o, np.array([hi[0] - g, hi[1] - g, top]) + o))
        steps.append((np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, top]) + o, way))
        j += 1
    X1 = w + n1 * t
    Y1 = w + n1 * t
    X3 = X1 - w - n2 * t3
    # c0, flight 1 (+x)
    step((-w / 2, -w / 2), (w / 2, w / 2), (1, 0))
    for i in range(n1):
        step((w / 2 + i * t, -w / 2), (w / 2 + (i + 1) * t, w / 2), (1, 0))
    step((X1 - w / 2, -w / 2), (X1 + w / 2, w / 2), (0, 1))
    for i in range(n1):
        step((X1 - w / 2, w / 2 + i * t), (X1 + w / 2, w / 2 + (i + 1) * t), (0, 1))
    step((X1 - w / 2, Y1 - w / 2), (X1 + w / 2, Y1 + w / 2), (-1, 0))
    for i in range(n2):
        step((X1 - w / 2 - (i + 1) * t3, Y1 - w / 2), (X1 - w / 2 - i * t3, Y1 + w / 2), (-1, 0))
    step((X3 - w / 2, Y1 - w / 2), (X3 + w / 2, Y1 + w / 2), (0, -1))
    for i in range(n2):
        step((X3 - w / 2, Y1 - w / 2 - (i + 1) * t3), (X3 + w / 2, Y1 - w / 2 - i * t3), (0, -1))
    # (c4: where it comes back to c0, H higher and H/k nearer, along d.)
    step((X3 - w / 2, X3 - w / 2), (X3 + w / 2, X3 + w / 2), (1, 0))
    objs = [cuboid(name, lo, hi, mat) for lo, hi in boxes]
    # What must be seen over the last of it: the first steps, as they would be in front of it if it were a real loop.
    for ob in objs[-4:]:
        cut(ob, [swept('sweep', lo, hi, d) for lo, hi in boxes[1:4]])
    # Their tops, bevelled a little, as stone is.
    for ob in objs:
        b = ob.modifiers.new('bevel', 'BEVEL')
        b.width, b.segments, b.limit_method = 0.012, 2, 'ANGLE'
    return objs, d, steps


def penrose_triangle(mat, origin=(0, 0, 0), L=3.0, s=0.5, name='tribar'):
    """The impossible triangle, as seen along d = (1, 1, 1)."""
    d = np.ones(3) / math.sqrt(3)
    o = np.array(origin, float)
    b1 = (o + [0, 0, 0], o + [L, s, s])
    b2 = (o + [L - s, s, 0], o + [L, L, s])
    b3 = (o + [L - s, L - s, s], o + [L, L, L])
    bars = [cuboid(name, *b, mat) for b in (b1, b2, b3)]
    # The top of the third bar is seen where the first bar's end is; the first bar must still be seen over it, there.
    cut(bars[2], [swept('sweep', o + [s, 0, 0], o + [L * 0.6, s, s], d)])
    for ob in bars:
        b = ob.modifiers.new('bevel', 'BEVEL')
        b.width, b.segments, b.limit_method = 0.015, 2, 'ANGLE'
    return bars, d


def flattened(objs, cam, to, w0):
    """Seen from `cam` looking at `to`, drawn as if from infinitely far (every ray along the camera's own way): each point's
    distance from the line of sight scaled by how far it is. The impossible things close up so, in a camera with depth."""
    cam, to = np.array(cam, float), np.array(to, float)
    f = (to - cam) / np.linalg.norm(to - cam)
    for o in objs:
        if o.type != 'MESH':
            continue
        kit.applied(o)
        M = np.array(o.matrix_world)
        co, _ = kit.points(o)
        wc = co @ M[:3, :3].T + M[:3, 3]
        rel = wc - cam
        w = rel @ f
        lat = rel - w[:, None] * f
        new = cam + w[:, None] * f + lat * (w / w0)[:, None]
        o.matrix_world = Matrix()
        kit.put(o, new)


def flat_point(p, cam, to, w0):
    cam, to, p = np.array(cam, float), np.array(to, float), np.array(p, float)
    f = (to - cam) / np.linalg.norm(to - cam)
    rel = p - cam
    w = rel @ f
    return cam + w * f + (rel - w * f) * (w / w0), w / w0


def blackboard_mat():
    m = kit.Mat('blackboard')
    p = m.at('Object', 1.0)
    smudge = m.noise(p, 1.4, 8, 0.6, 0.5)
    wipe = m.noise(m.at('Object', (0.5, 1, 4)), 2.0, 6, 0.6, 0.3)
    dust = m.math('ADD', m.math('MULTIPLY', m.ramp(smudge, 0.45, 0.75), 0.3), m.math('MULTIPLY', m.ramp(wipe, 0.5, 0.75), 0.2))
    m.stuff(m.mix(dust, (0.018, 0.026, 0.024), (0.09, 0.10, 0.10)), m.mix(dust, (0.75,) * 3, (0.9,) * 3), bump=m.noise(p, 300, 4), depth=0.0005)
    return m.mat


def chalk_mat():
    m = kit.Mat('chalk')
    p = m.at('Object', 1.0)
    grain = m.noise(p, 900, 3, 0.5)
    streak = m.noise(m.at('Object', (1, 1, 40)), 60, 4, 0.5)
    cover = m.ramp(m.math('ADD', m.math('MULTIPLY', grain, 0.6), m.math('MULTIPLY', streak, 0.4)), 0.30, 0.55)
    b = m.stuff((0.86, 0.86, 0.82), 0.95)
    m.to(cover, b.inputs['Alpha'])
    return m.mat
