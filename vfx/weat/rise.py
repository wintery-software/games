#!/usr/bin/env python3
"""The light that comes down on who gets up again in Weat (src/weat/risingLight.ts): its film, and the rose it leaves on the ground.

    uv run --with numpy --with pillow python vfx/weat/rise.py      (or any python that has both)

Writes src/weat/rise.webp and src/weat/riseFrames.json: one grey picture. Above, the pillar's frames, each telling how bright it is at each
place (its square root); what colour that is, the game says. Below, the rose: a window's tracery, seen from straight above. 1 unit is 1 m.

The pillar is of some hundreds of threads of light that hang on a round, turning slowly, each with its own light running down it; summed up as
they are seen from the side. It keeps time with its sound (player/respawn): a thread falls from above, meets the ground as the blow is heard
(STRIKES_S), opens at once into the pillar, which stands while the sound does, and then goes up from the ground thread by thread till it is gone.
"""
import io, json, os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
TO = os.path.join(HERE, '../../src/weat')
FPS, FRAMES, ACROSS = 24, 64, 16
TILE_W, TILE_H = 64, 256
W, H = 3.2, 17.0
STRIKES_S, STANDS_S = 0.21, 1.25
R = 0.92
THREADS, MOTES = 260, 60
ROSE = 256
rng = np.random.default_rng(7)


def smooth(a, b, v):
    k = np.clip((v - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


def pillar():
    # (Drawn twice as fine, then made small.)
    w, h = TILE_W * 2, TILE_H
    x = (np.arange(w) + 0.5) / w * W - W / 2
    y = (np.arange(h) + 0.5) / h * H
    turn = rng.uniform(0, 2 * np.pi, THREADS)
    r = np.where(rng.random(THREADS) < 0.6, rng.normal(1, 0.05, THREADS), rng.random(THREADS) ** 0.5)
    thick = rng.uniform(0.02, 0.06, THREADS)
    k = rng.uniform(0.25, 1, THREADS) ** 2
    way, phase, long = rng.uniform(1.5, 4.5, THREADS), rng.uniform(0, 1, THREADS), rng.uniform(2.5, 7, THREADS)
    goes = STANDS_S + 0.95 * rng.random(THREADS) ** 0.8
    m = dict(turn=rng.uniform(0, 2 * np.pi, MOTES), r=rng.uniform(0.3, 1.45, MOTES), v=rng.uniform(1.2, 4.2, MOTES), from_s=STRIKES_S + rng.uniform(0.02, 1.3, MOTES), life=rng.uniform(0.6, 1.25, MOTES), k=rng.uniform(0.25, 1, MOTES))
    for f in range(FRAMES):
        t = f / FPS
        since = t - STRIKES_S
        # How wide it is: one thread, then all of it at once, wider by a little ever after.
        open_ = 0.05 if since < 0 else 0.05 + (1 - np.exp(-since / 0.085)) + 0.05 * since
        light = 1.5 * np.exp(-max(0, since) / 0.16) + 0.95
        all_ = np.zeros((h, w))
        for i in range(THREADS):
            at = np.sin(turn[i] + 0.55 * t) * r[i] * R * open_
            wide = thick[i] * (0.5 + 0.5 * min(1, open_))
            across = np.exp(-(((x - at) / wide) ** 2))
            # (Its light runs down it; once it goes, more of it is dark.)
            going = smooth(goes[i] - 0.25, goes[i] + 0.35, t)
            runs = 0.5 + 0.5 * np.sin(2 * np.pi * (y / long[i] + phase[i] + t * way[i] / long[i]))
            down = 0.3 + 0.7 * runs**2
            down = down * (1 - going) + runs**3 * going * (1 - going)
            foot = 5.5 * max(0, t - goes[i] + 0.25) ** 1.6
            down = down * smooth(foot - 0.05, foot + 0.4 + foot * 0.5, y + 0.4)
            all_ += k[i] * down[:, None] * across[None, :]
        v = all_ * light / 11
        if since < 0:
            # The thread that falls, brightest at its end.
            front = H * (1 - (t / STRIKES_S) ** 1.5)
            v = np.exp(-((x / 0.075) ** 2))[None, :] * (smooth(front - 0.1, front + 0.5, y) * (0.45 + 1.1 * np.exp(-np.maximum(0, y - front) / 1.8)))[:, None]
        else:
            # What is in the middle of it, soft; and the ground, bright as it is met.
            v += (0.16 * np.exp(-((x / (0.75 * R * open_)) ** 2)))[None, :] * light * (1 - smooth(STANDS_S - 0.1, STANDS_S + 0.8, t))
            v += 0.9 * np.exp(-since / 0.2) * np.exp(-((x[None, :] / (1.15 * open_ + 0.05)) ** 2) - (y[:, None] / 0.7) ** 2)
        # Paler the higher it is, and gone before the film ends.
        v *= ((1 - 0.35 * smooth(1, H * 0.4, y)) * (1 - smooth(H * 0.3, H * 0.97, y)) ** 1.2)[:, None]
        for i in range(MOTES):
            age = (t - m['from_s'][i]) / m['life'][i]
            if not 0 < age < 1:
                continue
            a = m['turn'][i] + 1.5 * age
            px, py = m['r'][i] * np.sin(a) * (1 - 0.25 * age), 0.1 + 0.8 * (m['k'][i] * 7 % 1) + m['v'][i] * m['life'][i] * age * (0.6 + 0.4 * age)
            v += m['k'][i] * np.sin(np.pi * age) ** 0.6 * np.exp(-(((x[None, :] - px) / 0.045) ** 2) - ((y[:, None] - py) / 0.075) ** 2)
        # (Nothing at its sides, nor at its end.)
        v *= smooth(W / 2, W / 2 - 0.25, np.abs(x))[None, :] * smooth(FRAMES - 1, FRAMES - 8, f)
        v = v.reshape(h, TILE_W, 2).mean(2)
        yield np.sqrt(np.clip(v, 0, 1))[::-1]


def rose():
    """A rose window: twelve petals about a small round, arches in between, and the rounds that hold them."""
    n = ROSE * 3
    c = (np.arange(n) + 0.5) / n * 2 - 1
    x, y = np.meshgrid(c, -c)
    r, a = np.hypot(x, y), np.arctan2(y, x)
    v = np.zeros((n, n))
    line = lambda d, w=0.0115: np.exp(-((d / w) ** 2))
    for at, k in ((0.17, 0.8), (0.2, 0.5), (0.66, 0.9), (0.9, 1), (0.945, 0.6)):
        v = np.maximum(v, k * line(r - at))
    for i in range(12):
        t = i * np.pi / 6
        u, s = x * np.cos(t) + y * np.sin(t), -x * np.sin(t) + y * np.cos(t)
        # A petal: two arcs that meet at both its ends.
        along = np.clip((u - 0.2) / 0.46, 0, 1)
        half = 0.105 * np.sin(np.pi * along ** 0.75) ** 0.8
        v = np.maximum(v, 0.85 * line(np.abs(s) - half) * ((u > 0.2) & (u < 0.66)))
        t += np.pi / 12
        cx, cy = 0.78 * np.cos(t), 0.78 * np.sin(t)
        v = np.maximum(v, 0.75 * line(np.hypot(x - cx, y - cy) - 0.085))
        v = np.maximum(v, 0.7 * np.exp(-(np.hypot(x - 0.78 * np.cos(t - np.pi / 12), y - 0.78 * np.sin(t - np.pi / 12)) / 0.022) ** 2))
    v = np.maximum(v, 0.16 * smooth(0.95, 0.0, r))
    v *= smooth(0.995, 0.965, r)
    return np.sqrt(np.clip(v.reshape(ROSE, 3, ROSE, 3).mean((1, 3)), 0, 1))


if __name__ == '__main__':
    down = (FRAMES + ACROSS - 1) // ACROSS
    w, h = ACROSS * TILE_W, down * TILE_H + ROSE
    all_ = np.zeros((h, w))
    light = []
    for f, tile in enumerate(pillar()):
        j, i = divmod(f, ACROSS)
        all_[j * TILE_H : (j + 1) * TILE_H, i * TILE_W : (i + 1) * TILE_W] = tile
        light.append(float((tile[-TILE_H // 3 :] ** 2).mean()))
    all_[h - ROSE :, :ROSE] = rose()
    image = Image.fromarray((all_ * 255 + 0.5).astype(np.uint8), 'L')
    image.save(os.path.join(TO, 'rise.webp'), quality=84, method=6)
    most = max(light)
    with open(os.path.join(TO, 'riseFrames.json'), 'w') as o:
        json.dump(dict(fps=FPS, frames=FRAMES, across=ACROSS, tile=[TILE_W, TILE_H], wide=W, high=H, rose=ROSE, strikesS=STRIKES_S, w=w, h=h, light=[round(v / most, 3) for v in light]), o)
        o.write('\n')
    print(w, h, os.path.getsize(os.path.join(TO, 'rise.webp')) // 1024, 'KiB')
    image.save(os.environ['LOOK']) if 'LOOK' in os.environ else None
