"""Bakes the sparks of a critical blow in Weat into a film: python3 vfx/weat/spark.py

Eight pictures side by side in src/weat/spark.svg, in squares of the interface's own size (48 across, shown 96 px wide).
They are only a shape: the page draws it in `--critical` (src/styles/pixel.css). Kept under 4 KB, so that it comes with
the styles and is there for the first blow.
"""

import math
import random
from pathlib import Path

FRAMES, SIZE, SPARKS = 8, 48, 13
OUT = Path(__file__).parents[2] / 'src/weat/spark.svg'

random.seed(5)
sparks = [((i + random.uniform(-0.3, 0.3)) / SPARKS * math.tau, random.uniform(13, 23), random.choice([2, 3, 3])) for i in range(SPARKS)]


def picture(f):
    """The squares of one picture: (x, y, across)."""
    k = f / (FRAMES - 1)
    if f == 0:  # The blow itself: a small star.
        return [(22, 17, 4), (22, 21, 4), (22, 25, 4), (22, 29, 2), (18, 22, 4), (26, 22, 4), (15, 23, 2), (31, 23, 2), (23, 14, 2)]
    out = []
    for angle, far, size in sparks:
        r = 4 + (far - 4) * (1 - (1 - k) ** 2.2)
        across = max(1, round(size * (1.25 - k)))
        # (Each draws a tail after it while it is fast, and falls a little as it slows.)
        for back in range(3 if k < 0.4 else 2 if k < 0.7 else 1):
            at = r - back * across
            if at < 3:
                break
            x, y = 24 + math.cos(angle) * at, 24 + math.sin(angle) * at + 5 * k * k
            out.append((min(SIZE - across, max(0, round(x - across / 2))), min(SIZE - across, max(0, round(y - across / 2))), max(1, across - back)))
    return out


path = ''.join(f'M{x + f * SIZE} {y}h{n}v{n}h-{n}z' for f in range(FRAMES) for x, y, n in dict.fromkeys(picture(f)))
OUT.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {FRAMES * SIZE} {SIZE}" shape-rendering="crispEdges"><path d="{path}"/></svg>\n')
print(OUT, OUT.stat().st_size, 'bytes')
