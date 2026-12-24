"""Which part of Weat's land is made: the land is parts of 1024 cells each way, each a file of its own, told by its
corner, so many metres east and south of the first's (WEAT_PART, `-1024,0` the one west of it; the first, if nothing is told).

The first is what is told by hand too (weat_block.py, weat_near.py, weat_under.py). Any other is made with a margin all
round it, which is cut off as it is written: what lies across an edge is then the same in both.
"""
import os

PART = tuple(int(v) for v in os.environ.get('WEAT_PART', '0,0').split(','))
IS_FIRST = PART == (0, 0)
PART_SIZE = 1024
PAD = 0 if IS_FIRST else 64
SIZE = PART_SIZE + 2 * PAD

IS_DOWNTOWN = PART == (4608, -256)

def sea_at(x, z):
    """The height above the sea (m) that is y = 0 at a place of the part. The city rises by 60 m from north to south, and
    there are but 64 cells up: so what is y = 0 rises with it, too evenly to be seen (geo.ts has the same). Where it was
    made before the rest (from x = -3072 and z = -1024 to 1024), it is 4 m all over."""
    import numpy as np
    if IS_DOWNTOWN: return np.full(np.shape(x), 20.0)
    x, z = np.asarray(x, float) - PAD + PART[0], np.asarray(z, float) - PAD + PART[1]
    south = np.maximum(z - RISES_FROM, 0)
    even = lambda t: (t := np.clip(t, 0, 1)) * t * (3 - 2 * t)
    return (4 + SLOPE * np.where(south < 512, south ** 2 / 1024, south - 256)
            - 5 * even((-RISES_FROM - z) / 2048) - 3 * even((-3200 - x) / 2048))
RISES_FROM = 1152
SLOPE = 0.007

# Where something stands higher than there are cells, what is over so many (y) is drawn closer together, by so much.
MADE_FIRST = ((0, 0), (-1024, 0), (-1024, -1024), (-2048, -1024), (-3072, -1024))
CLOSER = (30, 0.44) if IS_DOWNTOWN else None if PART in MADE_FIRST else (44, 0.3)
# Between buildings as close as downtown's, what looks bare from the air is paved.
IS_PAVED = IS_DOWNTOWN

def risen(y):
    """How high something is on the land, of how high it is over y = 0."""
    if not CLOSER: return y
    import numpy as np
    from_, by = CLOSER
    return np.where(y > from_, from_ + (y - from_) * by, y)
