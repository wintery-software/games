"""你死了, in squares (src/weat/deathWord.ts), from the brush face Ma Shan Zheng (OFL, https://github.com/google/fonts/tree/main/ofl/mashanzheng):
   python3 scripts/weat-death-word.py MaShanZheng-Regular.ttf > src/weat/deathWord.ts"""
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

WORD, N, FINE, BOLD, FULL = '你死了', 42, 8, 3, 0.45
rnd = random.Random(5)
font = ImageFont.truetype(sys.argv[1], N * FINE)


def glyph(ch):
    """So many squares high and wide, one left clear all round for the edge."""
    big = Image.new('L', (N * FINE * 2, N * FINE * 2))
    ImageDraw.Draw(big).text((N * FINE // 2, N * FINE // 2), ch, font=font, fill=255, stroke_width=BOLD, stroke_fill=255)
    big = big.crop(big.getbbox())
    k = (N - 2) * FINE / max(big.size)
    big = big.resize([round(s * k) for s in big.size])
    whole = Image.new('L', (N * FINE, N * FINE))
    whole.paste(big, ((N * FINE - big.width) // 2, (N * FINE - big.height) // 2))
    return np.asarray(whole.resize((N, N), Image.BOX)) / 255 > FULL


def inked(g):
    """Wet: light along the upper left of each stroke, dark along its lower right, worn through where the brush ran dry; a dark edge round it."""
    at = lambda y, x: 0 <= y < N and 0 <= x < N and g[y, x]
    rows = []
    for y in range(N):
        row = ''
        for x in range(N):
            if not g[y, x]:
                row += 'k' if any(at(y + dy, x + dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1)) else '.'
            elif not at(y + 1, x) or not at(y, x + 1) or (not at(y + 2, x) and not at(y + 1, x + 1)):
                row += 'X'
            elif (not at(y - 1, x) or not at(y, x - 1)) and at(y + 2, x) and at(y, x + 2) and rnd.random() < 0.8:
                row += 'f'
            else:
                row += 'X' if at(y - 3, x) and at(y + 3, x) and (3 * x + 5 * y + (x * y) % 7) % 23 == 0 else 'x'
        rows.append(row)
    return rows


def trimmed(rows):
    """No wider than it is: 了 is half as wide as the others."""
    full = [x for x in range(N) if any(row[x] != '.' for row in rows)]
    return [row[full[0]:full[-1] + 1] for row in rows]


print("import { art } from './pixels'\n\n// What a player sees as they fall (components/WeatFell.tsx), as if brushed in blood: made by scripts/weat-death-word.py, never by hand.\n")
print('export const DEATH_WORD = [')
for ch in WORD:
    print('  art(`\n    ' + '\n    '.join(trimmed(inked(glyph(ch)))) + '`),')
print(']')
