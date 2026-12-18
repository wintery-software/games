"""零日漏洞: a man in a hood at a desk in the dark, seen over his shoulder; on his screen the code runs green, one line of it
red, and beside it a padlock springs open, the picture torn by glitches. Two playing cards lie by his keyboard."""
import math
import os

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.35, bloom=0.10, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
GREEN = (0.30, 1.0, 0.50)
RED = (1.0, 0.16, 0.20)
CYAN = (0.20, 0.85, 1.0)
MAGENTA = (1.0, 0.20, 0.85)
CODE = [
    '0x7ffd3a10  48 8b 45 f8 48 89 c7 e8',
    '0x7ffd3a18  1c fe ff ff 85 c0 74 2e',
    'int check_play(hand_t *h, play_t *p) {',
    '    if (p->size != table->size)',
    '        return DENY;',
    '    if (rank(p) <= rank(table) + 1)',
    '        return DENY;',
    '    memcpy(buf, p->cards, p->n * 8);',
    '    return ALLOW;',
    '}',
    '$ ./exploit --target check_play',
    '[*] leaking stack ........ ok',
    '[*] overwriting ret ...... ok',
    '[+] rule_check() BYPASSED',
    '[+] any play beats the table',
    '$ _',
]
HOT = 13


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(23)
    kit.world(0.004, (0.3, 0.4, 0.6))
    mono = bpy.data.fonts.load(os.path.join(kit.ASSETS, 'fonts', 'DejaVuSansMono.ttf'), check_existing=True)

    # The room: a desk against a wall, in the dark.
    TOP = 0.74
    desk = kit.Mat('desk')
    dp = desk.at('Object', 1.5)
    desk.stuff(desk.mix(1.0, desk.scan('wood_planks_grey', 'diff', dp), (0.16, 0.15, 0.15), 'MULTIPLY'), 0.45, bump=desk.scan('wood_planks_grey', 'disp', dp), depth=0.002)
    d = L.box('desk', (0.1, 0.72, TOP - 0.02), (1.9, 0.8, 0.04))
    d.data.materials.append(desk.mat)
    black = kit.Mat('plastic')
    black.stuff((0.012, 0.012, 0.014), 0.35)
    wall = kit.Mat('wall')
    wp = wall.at('Object', 0.6)
    wall.stuff(wall.mix(1.0, wall.scan('concrete_floor_worn_001', 'diff', wp), (0.22, 0.23, 0.25), 'MULTIPLY'), 0.85, bump=wall.scan('concrete_floor_worn_001', 'disp', wp), depth=0.004)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 1.3, 1.5), rotation=(math.pi / 2, 0, 0))
    bpy.context.object.scale = (8, 4, 1)
    bpy.context.object.data.materials.append(wall.mat)
    bpy.ops.mesh.primitive_plane_add(size=12)
    bpy.context.object.data.materials.append(wall.mat)

    # The screens: dark glass, lit from within by what is on them.
    def screen(c, w, h, turn):
        R = Matrix.Rotation(turn, 4, 'Z')
        T = Matrix.Translation(c) @ R
        bez = L.box('bezel', (0, 0, 0), (w + 0.024, 0.022, h + 0.024))
        bez.matrix_world = T @ Matrix.Translation((0, 0.012, 0)) @ Matrix.Diagonal((w + 0.024, 0.022, h + 0.024, 1))
        bez.data.materials.append(black.mat)
        g = kit.Mat('screen')
        g.stuff((0.0, 0.0, 0.0), 0.08, emit=(0.02, 0.06, 0.05), strength=1.0)
        bpy.ops.mesh.primitive_plane_add(size=1)
        s = bpy.context.object
        s.matrix_world = T @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Diagonal((w, h, 1, 1))
        s.data.materials.append(g.mat)
        foot = L.box('stand', (0, 0, 0), (1, 1, 1))
        foot.matrix_world = T @ Matrix.Translation((0, 0.06, (TOP - c[2]) / 2)) @ Matrix.Diagonal((0.05, 0.03, c[2] - TOP, 1))
        foot.data.materials.append(black.mat)
        base = L.box('base', (0, 0, 0), (1, 1, 1))
        base.matrix_world = T @ Matrix.Translation((0, 0.05, TOP - c[2] + 0.006)) @ Matrix.Diagonal((0.24, 0.18, 0.012, 1))
        base.data.materials.append(black.mat)
        return T

    def put(T, body, size, mat, x, z, align='LEFT'):
        """Text on a screen: at (x, z) across and up it, just before its glass."""
        t = L.text(body, size, mat, f=mono, align=align)
        t.matrix_world = T @ Matrix.Translation((x, -0.0015, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        return t

    def rect(T, x, z, w, h, mat, y=-0.001):
        bpy.ops.mesh.primitive_plane_add(size=1)
        o = bpy.context.object
        o.matrix_world = T @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Diagonal((w, h, 1, 1))
        o.data.materials.append(mat)
        return o

    green = L.glow('code', GREEN, 3.0)
    green_dim = L.glow('code dim', GREEN, 1.2)
    red = L.glow('alert', RED, 7.0)
    red_dim = L.glow('alert dim', RED, 1.4)
    white = L.glow('white', (1.0, 0.95, 0.95), 6.0)
    cyan = L.glow('glitch cyan', CYAN, 2.5)
    magenta = L.glow('glitch magenta', MAGENTA, 2.5)

    W, H = 0.62, 0.36
    T = screen((0.06, 0.92, 1.08), W, H, 0.0)
    # The code, down the left of the screen; its one red line.
    left, z0, step = -W / 2 + 0.02, H / 2 - 0.03, 0.0195
    for i, line in enumerate(CODE):
        z = z0 - i * step
        if i == HOT:
            rect(T, -W / 2 + 0.16, z, 0.30, step * 0.95, red_dim, -0.0008)
            put(T, line, 0.0125, white, left, z)
        else:
            put(T, line, 0.0118, green if i >= 10 or i < 2 else green_dim, left, z)
    # The padlock, sprung open, on the right of the screen.
    px, pz = W / 2 - 0.13, 0.02
    bw, bh, th = 0.11, 0.085, 0.006
    for x, z, w, h in ((px, pz + bh / 2, bw, th), (px, pz - bh / 2, bw, th), (px - bw / 2, pz, th, bh), (px + bw / 2, pz, th, bh)):
        rect(T, x, z, w, h, red)
    rect(T, px, pz, bw - th, bh - th, red_dim, -0.0005)
    bpy.ops.mesh.primitive_circle_add(vertices=24, radius=0.009, fill_type='NGON')
    kh = bpy.context.object
    kh.matrix_world = T @ Matrix.Translation((px, -0.0012, pz + 0.008)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    kh.data.materials.append(white)
    rect(T, px, pz - 0.008, 0.006, 0.02, white, -0.0012)
    # (the shackle: a hoop of bars, lifted out of the lock and swung aside)
    r, lift, swing = 0.036, 0.035, 0.03
    cx, cz = px - 0.018 + swing, pz + bh / 2 + lift
    n = 16
    pts = [(cx + r * math.cos(math.pi * k / n), cz + r * math.sin(math.pi * k / n)) for k in range(n + 1)]
    pts = [(cx + r, cz - lift - 0.005)] + pts + [(cx - r, cz - 0.004)]
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        mx, mz, ln = (ax + bx) / 2, (az + bz) / 2, math.hypot(bx - ax, bz - az)
        o = rect(T, mx, mz, ln + th * 0.6, th, red)
        o.matrix_world = T @ Matrix.Translation((mx, -0.001, mz)) @ Matrix.Rotation(-math.atan2(bz - az, bx - ax), 4, 'Y') @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Diagonal((ln + th * 0.6, th, 1, 1))
    put(T, '0-DAY', 0.034, red, px, pz - bh / 2 - 0.035, 'CENTER')
    put(T, 'ACCESS GRANTED', 0.0125, white, px, pz - bh / 2 - 0.065, 'CENTER')
    # The glitches: bands of the picture slipped sideways, split into cyan and magenta.
    for k in range(7):
        z = rng.uniform(-H / 2 + 0.02, H / 2 - 0.02)
        h = rng.uniform(0.002, 0.009)
        x = rng.uniform(-0.2, 0.2)
        w = rng.uniform(0.12, 0.45)
        rect(T, x, z, w, h, cyan if k % 2 else magenta, -0.0018)
    for i in (3, 8, 12):
        z = z0 - i * step
        put(T, CODE[i], 0.0118, magenta, left + 0.006, z + 0.0012).location.y -= 0.0002
        put(T, CODE[i], 0.0118, cyan, left - 0.005, z - 0.0010).location.y -= 0.0002

    # A second screen to his left, turned toward him: more code, scrolling.
    T2 = screen((-0.64, 0.80, 1.04), 0.44, 0.27, -0.55)
    for i in range(14):
        line = ' '.join(f'{v:02x}' for v in rng.integers(0, 256, 8))
        put(T2, f'{0x3a20 + i * 8:04x}  {line}', 0.0105, green_dim if i != 9 else red, -0.20, 0.115 - i * 0.0175)

    # The keyboard, and two cards by it.
    kb = L.box('keyboard', (0.03, 0.47, TOP + 0.011), (0.44, 0.15, 0.018))
    kb.data.materials.append(black.mat)
    key = kit.Mat('keys')
    key.stuff((0.02, 0.02, 0.022), 0.5)
    for j in range(5):
        for i in range(15):
            k = L.box('key', (0.03 - 0.19 + i * 0.0272, 0.47 - 0.055 + j * 0.0272, TOP + 0.023), (0.022, 0.022, 0.008))
            k.data.materials.append(key.mat)
    for face, at, spin in (('h1', (0.40, 0.44, TOP + 0.002), 0.5), ('s1', (0.44, 0.48, TOP + 0.003), -0.2)):
        c = L.card(face, 0.0, 0.0, size=0.35)
        c.location = at
        c.rotation_euler = (0, 0, spin)

    # The man: in a hood, sat at the desk, his hands at the keys.
    p = L.Person(L.MAN, skin='young_caucasian_male', clothes=('male_casualsuit01', 'shoes02'), hair='short02')
    hip = p.b.bones['upperleg01.L'][1][2]
    AT, TURN = (0.0, 0.0, 0.56 - hip), math.pi
    for s in 'LR':
        p.leg(s, forward=88, knee=85)
    p.bend(forward=12)
    p.look(down=8)
    p.reach('L', (-0.13, 0.42, TOP + 0.045), at=AT, turn=TURN)
    p.reach('R', (0.17, 0.44, TOP + 0.045), at=AT, turn=TURN)
    hoodie = L.robe_mat('hoodie', (0.012, 0.012, 0.014), 0.4)
    # (what he wears under it, as dark, so none of it shows through)
    p.make('man', at=AT, turn=TURN, mats={'male_casualsuit01': hoodie})
    top, skirt, hood = L.robe(p, hoodie, loose=0.038, deep=0.25)
    bpy.data.objects.remove(skirt)
    chair = L.box('chair', (0.0, -0.02, 0.50), (0.5, 0.48, 0.07))
    chair.data.materials.append(black.mat)

    # Light: the screens, and the cold of a window somewhere behind him.
    L.unseen(kit.lamp((0.06, 0.80, 1.08), (0, -0.2, 1.2), 14, 0.6, (0.45, 1.0, 0.65), name='screen glow', in_air=False))
    L.unseen(kit.lamp((0.40, 0.80, 1.10), (0, -0.2, 1.3), 4, 0.15, RED, name='lock glow', in_air=False))
    L.unseen(kit.lamp((-1.6, -1.4, 2.0), (0, 0.3, 1.2), 30, 1.2, (0.45, 0.58, 1.0), name='window', in_air=False))
    L.unseen(kit.lamp((1.2, -0.9, 1.9), (0, 0.1, 1.3), 18, 0.5, (0.5, 0.62, 1.0), name='rim', in_air=False))
    L.haze((0, 0.4, 1.4), (4, 3, 2.4), 0.006, (0.7, 0.8, 0.9), 0.5, 0.01, 0.8)
    head = Vector(p.mid_eyes())
    kit.camera((0.80, head.y - 1.30, head.z + 0.14), (-0.04, 0.92, 1.00), lens=50, fstop=2.8, focus=(0.06, 0.92, 1.08))
