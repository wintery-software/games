// A Flash game of version 5 or earlier keeps its text in the encoding of the computer it was made on (GBK, on a
// Chinese one), and Flash Player read it in the player's own. Ruffle reads such text as Western (Windows-1252), so
// Chinese comes out as «ÖÐÎÄ». Version 6 and later keep their text in UTF-8, which Ruffle reads as such. So a game
// listed with an `encoding` (games.json) is served remade: every piece of text in it (the scripts' strings, the
// text fields' text and names, the fonts' names, the frames' labels, the names its symbols are shared by) turned to
// UTF-8, and its version made 6. A script's jumps, and the length of its functions and `with` blocks, are counted in
// bytes, and text in UTF-8 is longer, so each is counted again; a clip's event flags are 16 bits before version 6
// and 32 from it, so they are widened.
//
// A game with key settings of its own lists the buttons that start changing a key (games.json `keyChange`): each
// is made to tell the shell first, setting _level0's KEY_CHANGE_VARIABLE, so the page can say that a key changed
// is one the pad no longer presses (keyChange.ts).

import { deflateSync, inflateSync } from 'node:zlib'

/** The version the remade game is: the first whose text is UTF-8. */
const UTF8_VERSION = 6

const u16 = (n) => {
  const b = Buffer.alloc(2)
  b.writeUInt16LE(n)
  return b
}
const u32 = (n) => {
  const b = Buffer.alloc(4)
  b.writeUInt32LE(n)
  return b
}

/** A reader of bits, from the most significant, at byte `at` of `b`. */
function bitsAt(b, at) {
  let bit = at * 8
  return {
    read(n) {
      let v = 0
      for (let k = 0; k < n; k++, bit++) v = v * 2 + ((b[bit >> 3] >> (7 - (bit & 7))) & 1)
      return v
    },
    /** The byte after the bits read, as a record of bits ends on a whole byte. */
    end: () => Math.ceil(bit / 8),
  }
}

/** Where a RECT starting at `at` ends. */
const rectEnd = (b, at) => {
  const r = bitsAt(b, at)
  r.read(4 * r.read(5))
  return r.end()
}

/** Where a MATRIX starting at `at` ends. */
const matrixEnd = (b, at) => {
  const r = bitsAt(b, at)
  if (r.read(1)) r.read(2 * r.read(5))
  if (r.read(1)) r.read(2 * r.read(5))
  r.read(2 * r.read(5))
  return r.end()
}

/** Where a CXFORMWITHALPHA starting at `at` ends. */
const colourEnd = (b, at) => {
  const r = bitsAt(b, at)
  const hasAdd = r.read(1)
  const hasMultiply = r.read(1)
  const n = r.read(4)
  r.read(4 * n * (hasAdd + hasMultiply))
  return r.end()
}

/** The game's text turned to UTF-8, each piece of it that is not plain ASCII told to `onForeign`. */
function texter(encoding, onForeign = () => {}) {
  const decoder = new TextDecoder(encoding)
  const turn = (raw) => {
    const text = decoder.decode(raw)
    if (raw.some((x) => x >= 0x80)) onForeign(text)
    return Buffer.from(text, 'utf8')
  }
  return {
    turn,
    /** The text ending in a zero byte at `at`, turned and with its zero; and where it ended. */
    string(b, at) {
      const end = b.indexOf(0, at)
      if (end < 0) throw new Error(`a string at ${at} has no end`)
      return [Buffer.concat([turn(b.subarray(at, end)), Buffer.from([0])]), end + 1]
    },
  }
}

// ---- Scripts.

const JUMP = 0x99
const IF = 0x9d
const WITH = 0x94
const PUSH = 0x96
const CONSTANT_POOL = 0x88
const GET_URL = 0x83
const SET_TARGET = 0x8b
const GOTO_LABEL = 0x8c
const DEFINE_FUNCTION = 0x9b
const DEFINE_FUNCTION_2 = 0x8e
const TRY = 0x8f

/** The bytes a pushed value of each type takes after its type, but a string (type 0). */
const PUSHED_SIZE = { 1: 4, 2: 0, 3: 0, 4: 1, 5: 1, 6: 8, 7: 4, 8: 1, 9: 2 }

/** A script (a list of actions, ending with a 0 action or the bytes' end), its text turned and its byte counts counted again. */
function script(b, text) {
  // Read: each action's place, code and body.
  const actions = []
  let at = 0
  while (at < b.length) {
    const code = b[at]
    if (code < 0x80) {
      actions.push({ at, code, body: Buffer.alloc(0), end: at + 1 })
      at += 1
      continue
    }
    const length = b.readUInt16LE(at + 1)
    actions.push({ at, code, body: b.subarray(at + 3, at + 3 + length), end: at + 3 + length })
    at += 3 + length
  }
  // Turn the text in each, then place them again.
  const turned = actions.map((a) => ({ ...a, body: turnAction(a.code, a.body, text) }))
  const placeOf = new Map()
  let to = 0
  for (const [i, a] of turned.entries()) {
    placeOf.set(actions[i].at, to)
    a.newAt = to
    to += a.code < 0x80 ? 1 : 3 + a.body.length
    a.newEnd = to
  }
  placeOf.set(b.length, to)
  const placed = (old) => {
    const p = placeOf.get(old)
    if (p === undefined) throw new Error(`a script reaches into the middle of an action (byte ${old})`)
    return p
  }
  // Count again what is counted in bytes: a jump's distance, and the length of a function's or a with's body.
  for (const [i, a] of turned.entries()) {
    const old = actions[i]
    if (a.code === JUMP || a.code === IF) {
      a.body = Buffer.from(a.body)
      a.body.writeInt16LE(placed(old.end + old.body.readInt16LE(0)) - a.newEnd, 0)
    } else if (a.code === WITH || a.code === DEFINE_FUNCTION || a.code === DEFINE_FUNCTION_2) {
      a.body = Buffer.from(a.body)
      const field = a.body.length - 2
      a.body.writeUInt16LE(placed(old.end + old.body.readUInt16LE(old.body.length - 2)) - a.newEnd, field)
    } else if (a.code === TRY) {
      a.body = Buffer.from(a.body)
      const sizes = [1, 3, 5].map((f) => old.body.readUInt16LE(f))
      let from = old.end
      let newFrom = a.newEnd
      for (const [k, size] of sizes.entries()) {
        const newTo = placed(from + size)
        a.body.writeUInt16LE(newTo - newFrom, 1 + 2 * k)
        from += size
        newFrom = newTo
      }
    }
  }
  return Buffer.concat(turned.map((a) => (a.code < 0x80 ? Buffer.from([a.code]) : Buffer.concat([Buffer.from([a.code]), u16(a.body.length), a.body]))))
}

/** An action's body with its text turned. */
function turnAction(code, body, text) {
  const strings = (at, count) => {
    const out = []
    for (let k = 0; k < count; k++) {
      const [s, next] = text.string(body, at)
      out.push(s)
      at = next
    }
    return [out, at]
  }
  switch (code) {
    case PUSH: {
      const out = []
      let at = 0
      while (at < body.length) {
        const type = body[at]
        if (type === 0) {
          const [s, next] = text.string(body, at + 1)
          out.push(Buffer.from([0]), s)
          at = next
        } else {
          const size = PUSHED_SIZE[type]
          if (size === undefined) throw new Error(`a value of unknown type ${type} is pushed`)
          out.push(body.subarray(at, at + 1 + size))
          at += 1 + size
        }
      }
      return Buffer.concat(out)
    }
    case CONSTANT_POOL: {
      const [out, at] = strings(2, body.readUInt16LE(0))
      return Buffer.concat([body.subarray(0, 2), ...out, body.subarray(at)])
    }
    case GET_URL: {
      const [out, at] = strings(0, 2)
      return Buffer.concat([...out, body.subarray(at)])
    }
    case SET_TARGET:
    case GOTO_LABEL: {
      const [out, at] = strings(0, 1)
      return Buffer.concat([...out, body.subarray(at)])
    }
    case DEFINE_FUNCTION: {
      const [[name], at] = strings(0, 1)
      const count = body.readUInt16LE(at)
      const [params, end] = strings(at + 2, count)
      return Buffer.concat([name, body.subarray(at, at + 2), ...params, body.subarray(end)])
    }
    case DEFINE_FUNCTION_2: {
      const [[name], at] = strings(0, 1)
      const count = body.readUInt16LE(at)
      const out = [name, body.subarray(at, at + 5)]
      let p = at + 5
      for (let k = 0; k < count; k++) {
        out.push(body.subarray(p, p + 1))
        const [s, next] = text.string(body, p + 1)
        out.push(s)
        p = next
      }
      return Buffer.concat([...out, body.subarray(p)])
    }
    case TRY: {
      if (body[0] & 4) return body
      const [[name], at] = strings(7, 1)
      return Buffer.concat([body.subarray(0, 7), name, body.subarray(at)])
    }
    default:
      return body
  }
}

// ---- Tags.

const tagOf = (type, body) =>
  body.length < 63 ? Buffer.concat([u16((type << 6) | body.length), body]) : Buffer.concat([u16((type << 6) | 63), u32(body.length), body])

/** The variable on _level0 (the shell) a button that starts changing a key sets (to true) as it is pressed. */
export const KEY_CHANGE_VARIABLE = 'shellKeyChange'

/** The script put before a key change button's own: `_level0.shellKeyChange = true`. */
const TELL_KEY_CHANGE = Buffer.concat([
  Buffer.from([PUSH]),
  u16(`_level0.${KEY_CHANGE_VARIABLE}`.length + 1 + 1 + 2),
  Buffer.from([0]),
  Buffer.from(`_level0.${KEY_CHANGE_VARIABLE}\0`, 'utf8'),
  Buffer.from([5, 1]),
  // SetVariable
  Buffer.from([0x1d]),
])

/**
 * The tags from `at` to the end tag (or the bytes' end), each remade as `how` says: its `text` turned (if any), as
 * `version`; the buttons `keyChange` lists telling the shell first.
 */
function tags(b, at, how) {
  const out = []
  while (at < b.length) {
    const head = b.readUInt16LE(at)
    at += 2
    const type = head >> 6
    let length = head & 63
    if (length === 63) {
      length = b.readUInt32LE(at)
      at += 4
    }
    const body = b.subarray(at, at + length)
    at += length
    out.push(tagOf(type, remade(type, body, how)))
    if (type === 0) break
  }
  return Buffer.concat(out)
}

/** A tag's body with its text turned (or as it was, if it holds none or there is none to turn). */
function remade(type, b, how) {
  const { version, text } = how
  // DefineSprite
  if (type === 39) return Buffer.concat([b.subarray(0, 4), tags(b, 4, how)])
  // DefineButton, DefineButton2: one that starts changing a key tells the shell first.
  const before = (type === 7 || type === 34) && how.keyChange.has(b.readUInt16LE(0)) ? TELL_KEY_CHANGE : Buffer.alloc(0)
  if (type === 7) return button(b, text, before)
  if (type === 34) return button2(b, text, before)
  if (!text) return b
  switch (type) {
    // DoAction
    case 12:
      return script(b, text)
    // DoInitAction
    case 59:
      return Buffer.concat([b.subarray(0, 2), script(b.subarray(2), text)])
    // PlaceObject2
    case 26:
      return placed(b, version, text)
    // DefineEditText
    case 37:
      return editText(b, text)
    // FrameLabel
    case 43: {
      const [s, at] = text.string(b, 0)
      return Buffer.concat([s, b.subarray(at)])
    }
    // ExportAssets
    case 56: {
      const out = [b.subarray(0, 2)]
      let at = 2
      for (let k = 0; k < b.readUInt16LE(0); k++) {
        const [s, next] = text.string(b, at + 2)
        out.push(b.subarray(at, at + 2), s)
        at = next
      }
      return Buffer.concat(out)
    }
    // ImportAssets
    case 57: {
      const [url, from] = text.string(b, 0)
      const out = [url, b.subarray(from, from + 2)]
      let at = from + 2
      for (let k = 0; k < b.readUInt16LE(from); k++) {
        const [s, next] = text.string(b, at + 2)
        out.push(b.subarray(at, at + 2), s)
        at = next
      }
      return Buffer.concat(out)
    }
    // DefineFont2, DefineFont3: the name, counted by its length; the flags no longer say its encoding (ANSI, Shift-JIS).
    case 48:
    case 75: {
      const length = b[4]
      const name = text.turn(b.subarray(5, 5 + length))
      return Buffer.concat([b.subarray(0, 2), Buffer.from([b[2] & ~0x50, b[3], name.length]), name, b.subarray(5 + length)])
    }
    // DefineFontInfo, DefineFontInfo2
    case 13:
    case 62: {
      const length = b[2]
      const name = text.turn(b.subarray(3, 3 + length))
      return Buffer.concat([b.subarray(0, 2), Buffer.from([name.length]), name, b.subarray(3 + length)])
    }
    default:
      return b
  }
}

/** A PlaceObject2: its name, and its clips' event scripts, their flags widened to 32 bits. */
function placed(b, version, text) {
  const flags = b[0]
  let at = 3
  if (flags & 0x02) at += 2
  if (flags & 0x04) at = matrixEnd(b, at)
  if (flags & 0x08) at = colourEnd(b, at)
  if (flags & 0x10) at += 2
  const out = [b.subarray(0, at)]
  if (flags & 0x20) {
    const [s, next] = text.string(b, at)
    out.push(s)
    at = next
  }
  if (flags & 0x40) {
    out.push(b.subarray(at, at + 2))
    at += 2
  }
  if (!(flags & 0x80)) return Buffer.concat([...out, b.subarray(at)])
  const flagsSize = version >= 6 ? 4 : 2
  const widened = (f) => Buffer.concat([f, Buffer.alloc(4 - f.length)])
  // Reserved, then the flags of all the events.
  out.push(b.subarray(at, at + 2), widened(b.subarray(at + 2, at + 2 + flagsSize)))
  at += 2 + flagsSize
  for (;;) {
    const events = b.subarray(at, at + flagsSize)
    at += flagsSize
    if (events.every((x) => x === 0)) {
      out.push(Buffer.alloc(4))
      break
    }
    const size = b.readUInt32LE(at)
    at += 4
    // A key's code comes first, for a key press (version 6 and later).
    const hasKey = version >= 6 && events[2] & 0x02
    const key = hasKey ? b.subarray(at, at + 1) : Buffer.alloc(0)
    const code = script(b.subarray(at + key.length, at + size), text)
    out.push(widened(events), u32(key.length + code.length), key, code)
    at += size
  }
  return Buffer.concat(out)
}

/** A script with its text turned (if there is text to turn), after `before`. */
const scriptAfter = (b, text, before) => Buffer.concat([before, text ? script(b, text) : b])

/** A DefineButton: its scripts, after its records, after `before`. */
function button(b, text, before) {
  if (!text && !before.length) return b
  let at = 2
  while (b[at] !== 0) at = matrixEnd(b, at + 5)
  at += 1
  return Buffer.concat([b.subarray(0, at), scriptAfter(b.subarray(at), text, before)])
}

/** A DefineButton2: each of its scripts, after `before`, counted by its length (0 for the last). */
function button2(b, text, before) {
  const offset = b.readUInt16LE(3)
  if (!offset || (!text && !before.length)) return b
  let at = 3 + offset
  const out = [b.subarray(0, at)]
  for (;;) {
    const size = b.readUInt16LE(at)
    const end = size ? at + size : b.length
    const code = scriptAfter(b.subarray(at + 4, end), text, before)
    out.push(u16(size ? 4 + code.length : 0), b.subarray(at + 2, at + 4), code)
    if (!size) break
    at = end
  }
  return Buffer.concat(out)
}

/** A DefineEditText: the variable it shows, and its first text. */
function editText(b, text) {
  let at = rectEnd(b, 2)
  const hasText = b[at] & 0x80
  const hasColour = b[at] & 0x04
  const hasMaxLength = b[at] & 0x02
  const hasFont = b[at] & 0x01
  const hasFontClass = b[at + 1] & 0x80
  const hasLayout = b[at + 1] & 0x20
  at += 2
  const out = []
  if (hasFont) at += 2
  if (hasFontClass) {
    out.push(b.subarray(0, at))
    const [s, next] = text.string(b, at)
    out.push(s)
    at = next
  } else out.push(b.subarray(0, at))
  const from = at
  if (hasFont) at += 2
  if (hasColour) at += 4
  if (hasMaxLength) at += 2
  if (hasLayout) at += 9
  out.push(b.subarray(from, at))
  const [name, next] = text.string(b, at)
  out.push(name)
  at = next
  if (hasText) {
    const [s, after] = text.string(b, at)
    out.push(s)
    at = after
  }
  return Buffer.concat([...out, b.subarray(at)])
}

/** The game `swf`'s tags remade as `how` says (see `tags`), after its header; and its version. */
function remake(swf, { encoding, keyChange = [] }, onForeign) {
  const kind = swf.subarray(0, 3).toString()
  if (kind !== 'FWS' && kind !== 'CWS') throw new Error(`not a SWF this reads (${kind})`)
  const isTurned = !!encoding && swf[3] < UTF8_VERSION
  const version = isTurned ? UTF8_VERSION : swf[3]
  const body = kind === 'CWS' ? inflateSync(swf.subarray(8)) : swf.subarray(8)
  const header = rectEnd(body, 0) + 4
  const how = {
    version: swf[3],
    text: isTurned ? texter(encoding, onForeign) : null,
    keyChange: new Set(keyChange),
  }
  return [Buffer.concat([body.subarray(0, header), tags(body, header, how)]), version]
}

/**
 * The game `swf` as it is played, remade as its listing (games.json) says: with an `encoding` (GBK…) and of version 5
 * or earlier, its text in UTF-8, as version 6; the buttons it lists in `keyChange` telling the shell. As it was, if
 * neither applies.
 */
export function remadeOf(swf, { encoding, keyChange } = {}) {
  if (!(encoding && swf[3] < UTF8_VERSION) && !keyChange) return swf
  const [made, version] = remake(swf, { encoding, keyChange })
  return Buffer.concat([Buffer.from('CWS'), Buffer.from([version]), u32(8 + made.length), deflateSync(made)])
}

/**
 * The text in a game of version 5 or earlier that is not plain ASCII (read as `encoding`): such a game needs its
 * encoding listed, or Ruffle shows that text garbled. None for a game of version 6 or later, whose text is UTF-8.
 */
export function foreignTextOf(swf, encoding = 'gbk') {
  const found = new Set()
  if (swf[3] < UTF8_VERSION) remake(swf, { encoding }, (text) => found.add(text))
  return [...found]
}
