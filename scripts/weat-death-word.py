"""你死了, in squares (src/weat/deathWord.ts), from the round face ZCOOL KuaiLe (OFL, https://github.com/google/fonts/tree/main/ofl/zcoolkuaile):
   python3 scripts/weat-death-word.py ZCOOLKuaiLe-Regular.ttf > src/weat/deathWord.ts"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

WORD, N, FINE, BOLD, FULL = '你死了', 32, 8, 1, 0.45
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


def drawn(g):
    """Ivory, its underside a shade darker, with a dark edge round it, two squares deep under it."""
    at = lambda y, x: 0 <= y < N and 0 <= x < N and g[y, x]
    near = lambda y, x: any(at(y + dy, x + dx) for dy in (-2, -1, 0, 1) for dx in (-1, 0, 1))
    return [''.join(('w' if at(y + 1, x) else 'W') if at(y, x) else 'k' if near(y, x) else '.' for x in range(N)) for y in range(N + 1)]


def trimmed(rows):
    """No wider than it is: 了 is narrower than the others."""
    full = [x for x in range(N) if any(row[x] != '.' for row in rows)]
    return [row[full[0]:full[-1] + 1] for row in rows]


print("import { art } from './pixels'\n\n// What a player sees as they fall (components/WeatFell.tsx): made by scripts/weat-death-word.py, never by hand.\n")
print('export const DEATH_WORD = [')
for ch in WORD:
    print('  art(`\n    ' + '\n    '.join(trimmed(drawn(glyph(ch)))) + '`),')
print(']')
