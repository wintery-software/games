// The skill cards' faces, printed as the playing cards' are (src/cards/art.ts): the same stock, in millimetres.
// A card held in a fan shows only its left edge, so its name is written down that edge, in its kind's ink; the
// rest of the face has the name large, a minion's health in the corner, and what the card does.

import { CARD_H, CARD_R, CARD_W, paper, rounded } from '../art'
import { seeded } from '@/shared/random'
import { SKILL_KEYS, SKILL_KIND_NAME, SKILLS, type SkillKey, type SkillKind } from './skills'

type G = CanvasRenderingContext2D

/** Each kind's ink: a spell's blue, a minion's amber, a secret's violet. */
export const SKILL_INK: Record<SkillKind, string> = { spell: '#0369a1', minion: '#b45309', secret: '#6d28d9' }
const INK_BLACK = '#16161a'
const FONT = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'

/** Text broken into lines no wider than `maxW`, no line starting with a stop. */
function wrap(g: G, text: string, maxW: number) {
  const lines: string[] = []
  let line = ''
  for (const ch of text) {
    if (line && g.measureText(line + ch).width > maxW && !'，。：；、'.includes(ch)) {
      lines.push(line)
      line = ch.trim()
    } else line += ch
  }
  if (line) lines.push(line)
  return lines
}

/** A skill card's face (rounded corners clear), to fit a canvas of w × h px. */
export function paintSkill(g: G, skill: SkillKey, w: number, h: number) {
  const info = SKILLS[skill]
  const ink = SKILL_INK[info.kind]
  g.save()
  g.clearRect(0, 0, w, h)
  g.scale(w / CARD_W, h / CARD_H)
  paper(g, seeded(SKILL_KEYS.indexOf(skill) * 13 + 5))
  // A line round the face, in the kind's ink.
  rounded(g, 2.6, 2.6, CARD_W - 5.2, CARD_H - 5.2, CARD_R - 0.8)
  g.strokeStyle = ink
  g.lineWidth = 0.9
  g.stroke()

  g.textAlign = 'center'
  g.textBaseline = 'middle'
  // Down the left edge: the name, a character under a character.
  const name = [...info.name]
  g.fillStyle = ink
  g.font = `600 8px ${FONT}`
  name.forEach((ch, i) => g.fillText(ch, 9.2, 11.5 + i * 9))

  // The kind, at the top; a minion's health in the corner.
  const mid = CARD_W / 2 + 4.5
  g.font = `600 3.6px ${FONT}`
  g.fillText(SKILL_KIND_NAME[info.kind], mid, 9)
  if (info.hp) {
    g.beginPath()
    g.arc(CARD_W - 10.5, 10.5, 5.2, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#fbfaf5'
    g.font = `700 7px Inter, ${FONT}`
    g.fillText(String(info.hp), CARD_W - 10.5, 10.9)
  }

  // The name, large.
  g.fillStyle = INK_BLACK
  const size = name.length <= 2 ? 15 : 11.5
  g.font = `600 ${size}px ${FONT}`
  g.fillText(info.name, mid, 31)
  g.fillStyle = ink
  g.fillRect(mid - 9, 42.2, 18, 0.7)

  // What it does.
  g.fillStyle = INK_BLACK
  g.font = `500 4.4px ${FONT}`
  const lines = wrap(g, info.text, CARD_W - 23)
  lines.forEach((line, i) => g.fillText(line, mid, 51 + i * 6.4))
  g.restore()
}

/** Every skill card's face, in the order of SKILL_KEYS: the layers after the playing cards' (src/cards/props.ts, FaceLayers). */
export const SKILL_FACES = SKILL_KEYS.map((skill) => (g: G, w: number, h: number) => paintSkill(g, skill, w, h))
