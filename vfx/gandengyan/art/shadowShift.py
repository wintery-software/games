"""转发: a phone lying lit on a table at night, a post on its screen with a playing card in its picture and the repost
button just pressed, glowing; behind it, out of focus, the next phone lights up as the card arrives on it."""
import math
import os

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.0, bloom=0.08, saturation=0.95, vignette=0.6, look='AgX - High Contrast')
TOP = 0.74
ACCENT = np.array([0.30, 0.85, 0.55])
CARD = 's1'


def canvas(W, H, bg):
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    return np.ones((H, W, 3)) * np.array(bg), yy, xx


def rrect(xx, yy, x0, y0, x1, y1, r):
    """Inside a rounded rectangle."""
    cx = np.clip(xx, x0 + r, x1 - r)
    cy = np.clip(yy, y0 + r, y1 - r)
    return (xx - cx) ** 2 + (yy - cy) ** 2 <= r * r


def stroke(img, xx, yy, pts, wd, colour):
    for p, q in zip(pts[:-1], pts[1:]):
        p, q = np.array(p, float), np.array(q, float)
        d = q - p
        t = np.clip(((xx - p[0]) * d[0] + (yy - p[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
        near = (xx - p[0] - t * d[0]) ** 2 + (yy - p[1] - t * d[1]) ** 2 <= wd * wd
        img[near] = colour


def paste(bpy, kit, img, xx, yy, face, x0, y0, w, ang=0.0):
    im = bpy.data.images.load(os.path.join(kit.ASSETS, 'prints', face + '.png'), check_existing=True)
    iw, ih = im.size
    px = np.array(im.pixels[:], np.float32).reshape(ih, iw, 4)[::-1]
    h = w * ih / iw
    cx, cy = x0 + w / 2, y0 + h / 2
    c, s = math.cos(ang), math.sin(ang)
    u = ((xx - cx) * c + (yy - cy) * s) / w + 0.5
    v = (-(xx - cx) * s + (yy - cy) * c) / h + 0.5
    inside = (u >= 0) & (u < 1) & (v >= 0) & (v < 1)
    sx = np.clip((u * (iw - 1)).astype(int), 0, iw - 1)
    sy = np.clip((v * (ih - 1)).astype(int), 0, ih - 1)
    a = px[sy, sx, 3:4] * inside[..., None]
    img[:] = img * (1 - a) + px[sy, sx, :3] * a


def repost_icon(img, xx, yy, x, y, s, colour, wd):
    """Two arrows chasing round a square: the sign for passing a post on."""
    x0, x1, y0, y1, d, a = x - s, x + s, y - s * 0.7, y + s * 0.7, s * 0.45, s * 0.35
    stroke(img, xx, yy, [(x0, y + d * 0.3), (x0, y0), (x1 - a * 0.2, y0)], wd, colour)
    stroke(img, xx, yy, [(x0 - a, y + d * 0.3 - a), (x0, y + d * 0.3 + 0.01), (x0 + a, y + d * 0.3 - a)], wd, colour)
    stroke(img, xx, yy, [(x1, y - d * 0.3), (x1, y1), (x0 + a * 0.2, y1)], wd, colour)
    stroke(img, xx, yy, [(x1 - a, y - d * 0.3 + a), (x1, y - d * 0.3 - 0.01), (x1 + a, y - d * 0.3 + a)], wd, colour)


def feed_screen(bpy, kit, W=540, H=1170):
    """The post: an avatar with no face, the lines of its text, a photo of a card on felt, and the row of buttons under it,
    the repost one pressed."""
    rng = np.random.default_rng(3)
    img, yy, xx = canvas(W, H, (0.035, 0.038, 0.045))
    grey, dim = np.array([0.42, 0.44, 0.48]), np.array([0.22, 0.23, 0.26])
    # (status bar)
    img[rrect(xx, yy, 36, 30, 96, 48, 6)] = grey
    img[rrect(xx, yy, 440, 32, 500, 48, 5)] = grey
    # (the post above, half gone off the top)
    img[rrect(xx, yy, 40, 80, 500, 190, 18)] = np.array([0.07, 0.075, 0.09])
    img[rrect(xx, yy, 0, 205, W, 207, 0)] = np.array([0.10, 0.10, 0.12])
    # (this post: its author, no face, only a colour)
    av = (xx - 76) ** 2 + (yy - 262) ** 2 <= 34 ** 2
    img[av] = np.array([0.36, 0.30, 0.55]) * (0.7 + 0.3 * ((yy[av] - 228) / 68))[:, None]
    img[rrect(xx, yy, 128, 236, 300, 254, 9)] = np.array([0.80, 0.82, 0.86])
    img[rrect(xx, yy, 128, 266, 240, 282, 8)] = dim
    for k, w in enumerate((440, 410, 260)):
        img[rrect(xx, yy, 40, 320 + k * 34, 40 + w, 338 + k * 34, 9)] = np.array([0.66, 0.68, 0.72])
    # (its picture: green felt under a lamp, the card on it)
    x0, y0, x1, y1 = 40, 440, 500, 880
    ph = rrect(xx, yy, x0, y0, x1, y1, 22)
    r = np.hypot((xx - 270) / 300, (yy - 640) / 280)
    felt = np.array([0.05, 0.26, 0.14])[None, None] * (1.0 - 0.55 * np.clip(r, 0, 1.4)[..., None] ** 2) * (0.92 + 0.08 * rng.random((H, W, 1)))
    img[ph] = felt[ph]
    sub = img.copy()
    paste(bpy, kit, sub, xx, yy, CARD, 185, 505, 170, ang=-0.12)
    img[ph] = sub[ph]
    # (buttons: reply, repost (pressed, its colour and a count), like, share)
    by = 940
    stroke(img, xx, yy, [(64, by - 14), (100, by - 14), (100, by + 8), (80, by + 8), (70, by + 18), (70, by + 8), (64, by + 8), (64, by - 14)], 2.6, grey)
    repost_icon(img, xx, yy, 205, by, 22, ACCENT * 1.5, 3.6)
    img[rrect(xx, yy, 240, by - 8, 262, by + 8, 5)] = ACCENT * 1.2
    th = np.linspace(0, 2 * math.pi, 60)
    heart = [(345 + 16 * math.sin(t) ** 3, by - 2 - (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in th]
    stroke(img, xx, yy, heart, 2.4, grey)
    stroke(img, xx, yy, [(452, by + 14), (452, by - 16)], 2.6, grey)
    stroke(img, xx, yy, [(440, by - 4), (452, by - 16), (464, by - 4)], 2.6, grey)
    # (a ring of light round the pressed one, as it plays on being pressed)
    ring = np.abs(np.hypot(xx - 205, yy - by) - 46) < 3.0
    img[ring] = ACCENT * 0.9
    # (the next post, below)
    img[rrect(xx, yy, 0, 1000, W, 1002, 0)] = np.array([0.10, 0.10, 0.12])
    img[(xx - 76) ** 2 + (yy - 1056) ** 2 <= 34 ** 2] = np.array([0.55, 0.36, 0.22])
    img[rrect(xx, yy, 128, 1032, 280, 1050, 9)] = np.array([0.80, 0.82, 0.86])
    img[rrect(xx, yy, 40, 1110, 470, 1128, 9)] = np.array([0.66, 0.68, 0.72])
    return np.clip(img, 0, 4) ** 2.2


def lock_screen(bpy, kit, W=540, H=1170):
    """The next phone, woken: a dark lock screen, the time, and a notification come in with the card in it."""
    img, yy, xx = canvas(W, H, (0.03, 0.035, 0.06))
    g = np.clip(1 - yy / H, 0, 1)[..., None]
    img = img + np.array([0.05, 0.04, 0.10]) * g
    img[rrect(xx, yy, 150, 170, 390, 260, 20)] = np.array([0.85, 0.86, 0.9])
    img[rrect(xx, yy, 30, 400, 510, 560, 34)] = np.array([0.22, 0.23, 0.27])
    img[(xx - 90) ** 2 + (yy - 480) ** 2 <= 30 ** 2] = ACCENT
    repost_icon(img, xx, yy, 90, 480, 14, np.array([0.03, 0.04, 0.05]), 3.0)
    img[rrect(xx, yy, 140, 445, 330, 465, 9)] = np.array([0.85, 0.86, 0.9])
    img[rrect(xx, yy, 140, 482, 300, 500, 9)] = np.array([0.55, 0.56, 0.6])
    paste(bpy, kit, img, xx, yy, CARD, 410, 418, 82)
    return np.clip(img, 0, 4) ** 2.2


def build(bpy, kit):
    from mathutils import Matrix, Vector
    kit.world(0.002, (0.3, 0.35, 0.5))

    def screen_mat(name, pic, strength):
        H_, W_ = pic.shape[:2]
        im = bpy.data.images.new(name, W_, H_, float_buffer=True)
        im.pixels.foreach_set(np.concatenate([pic[::-1], np.ones((H_, W_, 1))], 2).astype(np.float32).ravel())
        im.pack()
        m = kit.Mat(name)
        tx = m.new('ShaderNodeTexImage')
        tx.image = im
        m.to(m.new('ShaderNodeTexCoord').outputs['UV'], tx.inputs[0])
        m.stuff((0.0, 0.0, 0.0), 0.1, emit=tx.outputs[0], strength=strength, Coat_Weight=1.0, Coat_Roughness=0.04)
        return m.mat

    black = kit.Mat('phone')
    black.stuff((0.01, 0.01, 0.012), 0.25, Coat_Weight=0.6, Coat_Roughness=0.1)
    rim = kit.Mat('phone rim')
    rim.stuff((0.55, 0.56, 0.58), 0.22, metal=1.0)

    def phone(at, turn, mat):
        T = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z')
        body = L.cuboid('phone', (-0.0365, -0.0765, 0.0), (0.0365, 0.0765, 0.0082), rim.mat, bevel=0.0035)
        body.matrix_world = T
        back = L.cuboid('phone back', (-0.035, -0.075, -0.0002), (0.035, 0.075, 0.0084), black.mat, bevel=0.003)
        back.matrix_world = T
        bpy.ops.mesh.primitive_plane_add(size=1)
        s = bpy.context.object
        s.matrix_world = T @ Matrix.Translation((0, 0, 0.0086)) @ Matrix.Diagonal((0.0665, 0.1440, 1, 1))
        s.data.materials.append(mat)
        return T

    # The table: dark wood, a ring left by a glass, nothing else on it but the two phones.
    wood = kit.Mat('table')
    wp = wood.at('Object', 1.2)
    wood.stuff(wood.mix(1.0, wood.scan('dark_wood', 'diff', wp), (0.35, 0.33, 0.31), 'MULTIPLY'), wood.math('MULTIPLY', wood.scan('dark_wood', 'rough', wp), 0.7),
               bump=wood.scan('dark_wood', 'disp', wp), depth=0.001, Coat_Weight=0.3, Coat_Roughness=0.2)
    L.cuboid('table', (-1.2, -0.6, TOP - 0.04), (1.2, 1.2, TOP), wood.mat, bevel=0.004)

    near = phone(Vector((0.0, 0.0, TOP)), 0.18, screen_mat('feed', feed_screen(bpy, kit), 1.8))
    phone(Vector((0.13, 0.22, TOP)), -0.35, screen_mat('lock', lock_screen(bpy, kit), 1.6))

    # Where the room is: a warm lamp far off, out of focus; the screens are the light here.
    bulb = kit.Mat('far lamp')
    bulb.stuff((0, 0, 0), 1.0, emit=(1.0, 0.62, 0.32), strength=30.0)
    for x, y, z in ((-0.7, 2.4, TOP + 0.55), (0.9, 3.2, TOP + 0.9)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.035, location=(x, y, z))
        bpy.context.object.data.materials.append(bulb.mat)
    kit.lamp((-0.7, 2.4, TOP + 0.6), None, 25, 0.3, (1.0, 0.62, 0.32), 'POINT', name='far lamp')
    L.unseen(kit.lamp((0.0, 0.0, TOP + 0.12), None, 0.25, 0.07, (0.75, 0.8, 0.9), 'POINT', name="screen's light"))
    L.unseen(kit.lamp((0.13, 0.22, TOP + 0.12), None, 0.15, 0.07, (0.7, 0.72, 0.95), 'POINT', name="next screen's light"))
    L.haze((0, 1.2, TOP + 0.6), (3, 3, 1.4), 0.004, (0.7, 0.72, 0.8), 0.5, 0.02, 0.6)

    kit.camera((-0.02, -0.21, TOP + 0.24), (0.05, 0.06, TOP), lens=38, fstop=2.2, focus=tuple(near @ Vector((0.0, -0.01, 0.0))))
