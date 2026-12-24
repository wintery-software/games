"""你死了, YOU DIED and the like, in squares (src/weat/deathWord.ts), from the round faces ZCOOL KuaiLe and, for Korean, Jua (both OFL, https://github.com/google/fonts/tree/main/ofl/zcoolkuaile and …/jua):
   python3 scripts/weat-death-word.py ZCOOLKuaiLe-Regular.ttf Jua-Regular.ttf > src/weat/deathWord.ts"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

# In each language: a word for each part in capitals of its own, or one drawn sign by sign.
SIGNS = {'zh-CN': '你死了', 'zh-TW': '你死了', 'ja': '死亡', 'ko': '사망'}
LATIN = {'en': ['YOU', 'DIED'], 'es': ['HAS', 'MUERTO']}
N, FINE, BOLD, FULL = 32, 8, 1, 0.45
HIGH, APART, SPACE = 15, 3, 4
font, korean = [ImageFont.truetype(f, N * FINE) for f in sys.argv[1:3]]


def glyph(ch, font):
    """So many squares high and wide, one left clear all round for the edge."""
    big = Image.new('L', (N * FINE * 2, N * FINE * 2))
    ImageDraw.Draw(big).text((N * FINE // 2, N * FINE // 2), ch, font=font, fill=255, stroke_width=BOLD, stroke_fill=255)
    big = big.crop(big.getbbox())
    k = (N - 2) * FINE / max(big.size)
    big = big.resize([round(s * k) for s in big.size])
    whole = Image.new('L', (N * FINE, N * FINE))
    whole.paste(big, ((N * FINE - big.width) // 2, (N * FINE - big.height) // 2))
    return np.asarray(whole.resize((N, N), Image.BOX)) / 255 > FULL


def latin(word):
    """A word of capitals, each letter by itself, `HIGH` squares high and `APART` from the next, one left clear all round."""
    k = HIGH / (lambda b: b[3] - b[1])(font.getbbox('E', stroke_width=BOLD))
    letters = []
    for ch in word:
        l, t, r, b = font.getbbox(ch, stroke_width=BOLD)
        big = Image.new('L', (r - l, b - t))
        ImageDraw.Draw(big).text((-l, -t), ch, font=font, fill=255, stroke_width=BOLD, stroke_fill=255)
        letters.append(np.asarray(big.resize((max(1, round((r - l) * k)), HIGH), Image.BOX)) / 255 > FULL)
    apart = np.zeros((HIGH, APART), bool)
    row = np.hstack([p for l in letters for p in (l, apart)][:-1])
    return np.pad(row, ((1, 2), (1, 1)))


def drawn(g):
    """Ivory, its underside a shade darker, with a dark edge round it, two squares deep under it."""
    high, wide = g.shape
    at = lambda y, x: 0 <= y < high and 0 <= x < wide and g[y, x]
    near = lambda y, x: any(at(y + dy, x + dx) for dy in (-2, -1, 0, 1) for dx in (-1, 0, 1))
    return [''.join(('w' if at(y + 1, x) else 'W') if at(y, x) else 'k' if near(y, x) else '.' for x in range(wide)) for y in range(high + (high == N))]


def trimmed(rows):
    """No wider than it is: 了 is narrower than the others."""
    full = [x for x in range(N) if any(row[x] != '.' for row in rows)]
    return [row[full[0]:full[-1] + 1] for row in rows]


print("import type { Locale } from '../i18n/locales'\nimport { art } from './pixels'\n\n// What a player sees as they fall (components/WeatFell.tsx): made by scripts/weat-death-word.py, never by hand.\n")
told = lambda rows: print('    art(`\n      ' + '\n      '.join(rows) + '`),')
print("/** By the language: its parts from left to right. */\nexport const DEATH_WORD: Record<Locale, readonly (readonly string[])[]> = {")
for locale in ['zh-CN', 'en', 'zh-TW', 'ja', 'ko', 'es']:
    print(f"  {locale if locale.isalpha() else repr(locale)}: [")
    for ch in SIGNS.get(locale, ''):
        told(trimmed(drawn(glyph(ch, korean if locale == 'ko' else font))))
    for i, word in enumerate(LATIN.get(locale, [])):
        told([row + '.' * (SPACE if i < len(LATIN[locale]) - 1 else 0) for row in drawn(latin(word))])
    print('  ],')
print('}')
