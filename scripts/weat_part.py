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
