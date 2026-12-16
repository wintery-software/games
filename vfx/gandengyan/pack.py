"""Packs an effect's pictures into the sheets the game plays (flipbook.ts): COLS x ROWS pictures each.

`light`: the light its dust gives back, times how much hides what is behind (their square roots: finer in the dark);
`cover`: how much of what is behind it hides; both for its `front` half and its `back` one. `speed`: how far what is
seen at a place goes in a frame of the simulation, across and up (red and green the front's, blue and, in a second, the back's).
"""
import glob, os

COLS, ROWS = 8, 6


def pack(bpy, np, name, kind, work, views, size):
    frames = os.path.join(work, 'frames')
    sheets = os.path.join(work, 'sheets')
    os.makedirs(sheets, exist_ok=True)
    for old in glob.glob(os.path.join(sheets, '*.png')):
        os.remove(old)

    def read(path):
        im = bpy.data.images.load(path, check_existing=False)
        im.colorspace_settings.name = 'Non-Color'
        w, h = im.size
        px = np.empty(w * h * 4, dtype=np.float32)
        im.pixels.foreach_get(px)
        bpy.data.images.remove(im)
        return px.reshape(h, w, 4)[::-1]  # (from the top)

    def write(path, a):
        h, w = a.shape[:2]
        im = bpy.data.images.new('sheet', w, h, alpha=False, float_buffer=False)
        im.colorspace_settings.name = 'Non-Color'
        out = np.ones((h, w, 4), dtype=np.float32)
        out[..., :3] = a if a.ndim == 3 else a[..., None]
        im.pixels.foreach_set(np.clip(out[::-1], 0, 1).ravel())
        im.filepath_raw = path
        im.file_format = 'PNG'
        im.save()
        bpy.data.images.remove(im)

    linear = lambda v: np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
    n = COLS * ROWS
    for view in views:
        have = sorted(int(f[-7:-4]) for f in glob.glob(os.path.join(frames, f'{view}-front-[0-9]*.png')))
        # As many pictures as there is room for, as evenly through it as they come (the player counts them the same way:
        # flipbook.ts, pictureAt).
        picked = [have[int(i * (len(have) - 1) / (n - 1) + 0.5)] for i in range(n)]
        small = size // 4
        light, cover = {}, {}
        speeds = np.full((ROWS * small, COLS * small, 4), 0.5, dtype=np.float32)
        for h, half in enumerate(('front', 'back')):
            L = np.zeros((ROWS * size, COLS * size), dtype=np.float32)
            A = np.zeros_like(L)
            for i, f in enumerate(picked):
                y, x = i // COLS, i % COLS
                px = read(os.path.join(frames, f'{view}-{half}-{f:03d}.png'))
                a = px[..., 3]
                # (Nothing at a picture's own edge, or it would show there.)
                e = np.clip(np.minimum(np.arange(size), np.arange(size)[::-1]) / (size * 0.05), 0, 1)
                a = a * e[None, :] * e[:, None]
                A[y * size:(y + 1) * size, x * size:(x + 1) * size] = a
                L[y * size:(y + 1) * size, x * size:(x + 1) * size] = linear(px[..., :3]).mean(axis=2) * a
                sp = read(os.path.join(frames, f'{view}-{half}-speed-{f:03d}.png'))
                sa = sp[..., 3:4]
                v = (sp[..., :2] * 2 - 1) * kind.SPEED / kind.FPS / kind.SPAN  # pictures' widths, a frame
                # Smoothed, weighed by how much there is; where there is nothing, what is about it.
                num, den = v * sa, sa.copy()
                for _ in range(3):
                    for axis in (0, 1):
                        num = (np.roll(num, 1, axis) + 2 * num + np.roll(num, -1, axis)) / 4
                        den = (np.roll(den, 1, axis) + 2 * den + np.roll(den, -1, axis)) / 4
                v = num / np.maximum(den, 1e-3)
                speeds[y * small:(y + 1) * small, x * small:(x + 1) * small, h * 2:h * 2 + 2] = v / (2 * kind.REACH) + 0.5
            light[half], cover[half] = L, A
        top = max(np.percentile(v[v > 0.02], 99.7) for v in light.values())
        for half in light:
            write(os.path.join(sheets, f'{name}-{view}-{half}-light.png'), np.sqrt(light[half] / top))
            write(os.path.join(sheets, f'{name}-{view}-{half}-cover.png'), cover[half])
            h = 0 if half == 'front' else 2
            write(os.path.join(sheets, f'{name}-{view}-{half}-speed.png'), np.concatenate([speeds[..., h:h + 2], np.full(speeds.shape[:2] + (1,), 0.5, dtype=np.float32)], axis=2))
        print('packed', view, 'pictures', picked[0], '-', picked[-1], 'of', len(have), 'frames, brightest', round(float(top), 3))
