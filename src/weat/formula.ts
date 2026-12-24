// A formula of numbers, as an admin writes one (luckPolicy.ts): read into a tree here and reckoned from it, so that
// nothing written is ever run as code. It has numbers, the names it is given, what is reckoned and compared as in
// JavaScript (true is 1, false 0), and the functions below.

export const FORMULA_MOST = 200
/** How deep one thing may lie in another. */
const DEPTH_MOST = 40

/** What is wrong with it: a sign or a name that is none, one too many or missing, a %; and where. `none`: nothing is written. */
export type FormulaError = { at: number; what: 'none' | 'long' | 'sign' | 'name' | 'function' | 'percent' | 'end' | 'extra' | 'counts'; word?: string }
export type Values = Record<string, number>
/** `names`: those of the values it asks for. */
export type Formula = { run(values: Values): number; names: ReadonlySet<string> }

type Node = (values: Values) => number
type Fn = { least: number; most: number; of: (...v: number[]) => number }
const FUNCTIONS = new Map<string, Fn>(
  Object.entries({
    min: { least: 1, most: 9, of: Math.min },
    max: { least: 1, most: 9, of: Math.max },
    clamp: { least: 3, most: 3, of: (v, low, high) => Math.min(high, Math.max(low, v)) },
    if: { least: 3, most: 3, of: (is, a, b) => (is ? a : b) },
    abs: { least: 1, most: 1, of: Math.abs },
    round: { least: 1, most: 1, of: Math.round },
    floor: { least: 1, most: 1, of: Math.floor },
    ceil: { least: 1, most: 1, of: Math.ceil },
    mod: { least: 2, most: 2, of: (a, b) => ((a % b) + b) % b },
    sqrt: { least: 1, most: 1, of: Math.sqrt },
    sin: { least: 1, most: 1, of: Math.sin },
    cos: { least: 1, most: 1, of: Math.cos },
  } satisfies Record<string, Fn>),
)
export const FUNCTION_NAMES = [...FUNCTIONS.keys()]

/** The signs between two things, those that bind the least first. */
const BETWEEN: Record<string, (a: number, b: number) => number>[] = [
  { '||': (a, b) => +(!!a || !!b) },
  { '&&': (a, b) => +(!!a && !!b) },
  { '==': (a, b) => +(a === b), '!=': (a, b) => +(a !== b) },
  { '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b), '<': (a, b) => +(a < b), '>': (a, b) => +(a > b) },
  { '+': (a, b) => a + b, '-': (a, b) => a - b },
  { '*': (a, b) => a * b, '/': (a, b) => a / b },
]
/** What is written for them in mathematics. */
const SAME: Record<string, string> = { '×': '*', '÷': '/', '−': '-', '–': '-', '≤': '<=', '≥': '>=', '≠': '!=' }
/** The full-width forms of all that ASCII has, so far over it (U+FF01 to U+FF5E); and the Chinese full stop, U+3002. */
const plainOf = (code: number) => (code >= 0xff01 && code <= 0xff5e ? String.fromCharCode(code - 0xfee0) : code === 0x3002 ? '.' : null)

type Token = { is: 'number' | 'name' | 'sign' | 'end'; text: string; at: number }
const TOKEN = /^(?:(\d+(?:\.\d+)?|\.\d+)|([A-Za-z_]\w*)|(\|\||&&|[=!<>]=|[-+*/^()?:,<>=!%]))/

class Wrong extends Error {
  constructor(readonly error: FormulaError) {
    super(error.what)
  }
}

function tokensOf(text: string): Token[] {
  const all: Token[] = []
  // (Where each character of what is read stood in what was typed.)
  const at: number[] = []
  let read = ''
  for (let i = 0; i < text.length; i++) {
    // (A keyboard set to Chinese types full-width ones.)
    const c = SAME[text[i]] ?? plainOf(text.charCodeAt(i)) ?? text[i]
    for (const one of c) (read += one), at.push(i)
  }
  for (let i = 0; i < read.length; ) {
    if (/\s/.test(read[i])) {
      i++
      continue
    }
    const m = read.slice(i).match(TOKEN)
    if (!m) throw new Wrong({ at: at[i], what: 'sign', word: text[at[i]] })
    all.push({ is: m[1] ? 'number' : m[2] ? 'name' : 'sign', text: m[0], at: at[i] })
    i += m[0].length
  }
  return [...all, { is: 'end', text: '', at: text.length }]
}

/** The formula as written, asking for no name but `known`; or what is wrong with it. */
export function formulaOf(text: string, known: ReadonlySet<string>): Formula | { error: FormulaError } {
  try {
    if (!text.trim()) throw new Wrong({ at: 0, what: 'none' })
    if (text.length > FORMULA_MOST) throw new Wrong({ at: FORMULA_MOST, what: 'long' })
    const tokens = tokensOf(text)
    const names = new Set<string>()
    let i = 0
    let depth = 0
    const isNext = (sign: string) => tokens[i].is === 'sign' && tokens[i].text === sign
    const take = (sign: string) => isNext(sign) && !!++i
    const wrong = (what: FormulaError['what'] = tokens[i].is === 'end' ? 'end' : tokens[i].text === '%' ? 'percent' : 'extra', t = tokens[i]) => new Wrong({ at: t.at, what, word: t.text })
    const need = (sign: string) => {
      if (!take(sign)) throw wrong()
    }

    const whole = (): Node => {
      if (++depth > DEPTH_MOST) throw wrong('long')
      const is = between(0)
      let node = is
      if (take('?')) {
        const a = whole()
        need(':')
        const b = whole()
        node = (v) => (is(v) ? a(v) : b(v))
      }
      depth--
      return node
    }
    const between = (level: number): Node => {
      if (level === BETWEEN.length) return signed()
      let node = between(level + 1)
      for (;;) {
        // (One = is as good as two: nothing is ever set.)
        const text = isNext('=') ? '==' : tokens[i].text
        const of = tokens[i].is === 'sign' && Object.hasOwn(BETWEEN[level], text) ? BETWEEN[level][text] : null
        if (!of) return node
        i++
        const [a, b] = [node, between(level + 1)]
        node = (v) => of(a(v), b(v))
      }
    }
    const signed = (): Node => {
      const sign = ['-', '+', '!'].find((s) => take(s))
      if (!sign) return power()
      if (++depth > DEPTH_MOST) throw wrong('long')
      const of = signed()
      depth--
      return sign === '-' ? (v) => -of(v) : sign === '!' ? (v) => +!of(v) : of
    }
    const power = (): Node => {
      const base = one()
      if (!take('^')) return base
      const by = signed()
      return (v) => base(v) ** by(v)
    }
    const one = (): Node => {
      const t = tokens[i]
      if (t.is === 'number') {
        i++
        const n = Number(t.text)
        return () => n
      }
      if (t.is === 'name') {
        i++
        if (isNext('(')) {
          const fn = FUNCTIONS.get(t.text)
          if (!fn) throw wrong('function', t)
          i++
          const given: Node[] = []
          if (!isNext(')')) do given.push(whole())
            while (take(','))
          need(')')
          if (given.length < fn.least || given.length > fn.most) throw wrong('counts', t)
          return (v) => fn.of(...given.map((g) => g(v)))
        }
        if (!known.has(t.text)) throw wrong('name', t)
        names.add(t.text)
        return (v) => v[t.text]
      }
      if (!take('(')) throw wrong()
      const inside = whole()
      need(')')
      return inside
    }

    const run = whole()
    if (tokens[i].is !== 'end') throw wrong()
    return { run, names }
  } catch (e) {
    if (e instanceof Wrong) return { error: e.error }
    throw e
  }
}
