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

# The height above the sea (m) that is y = 0: downtown lies higher than the rest, and its land as near y = 0 as there.
SEA_Y = {(4608, -256): 20}.get(PART, 4)
# There are 64 cells up. Where towers stand higher, what is over so many (y) is drawn closer together, by so much.
CLOSER = {(4608, -256): (30, 0.44)}.get(PART)
# Between buildings as close as downtown's, what looks bare from the air is paved.
IS_PAVED = PART == (4608, -256)

def risen(y):
    """How high something is on the land, of how high it is over y = 0."""
    if not CLOSER: return y
    import numpy as np
    from_, by = CLOSER
    return np.where(y > from_, from_ + (y - from_) * by, y)
