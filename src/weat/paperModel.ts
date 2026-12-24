// The papers of a gun range (range.ts), drawn: before each lane a sheet with a figure on it, held by two clips under its
// wire, that runs along that to where it is sent; and through it a hole for each shot, its edge bright, as on the
// sheets made to be read from afar.

import * as T from 'three'

import { Builder } from './model'
import { FIGURE, HOLE, LANES, newPaper, PAPER, paperAt, RING, SHEET, type Hole, type Paper } from './range'

const [OLD_SHEET, CLIP] = ['#e4d6b4', '#5a6066']
const SHEET_T = 0.016
/** How high the wire is over the middle of a sheet. */
const WIRE_UP = 1.05
/** How soon it is there, sent off (1/s), and the fastest it goes (m/s). */
const RUN_K = 3.2
const RUN_MOST = 9

function sheetGeometry(lane: number) {
  const b = new Builder(lane + 40)
  for (const s of [-1, 1]) b.box(0.03, WIRE_UP - PAPER.h / 2 + 0.05, 0.03, CLIP, s * 0.2, PAPER.h / 2 - 0.05, 0, 0, 0)
  b.box(0.5, 0.05, 0.07, CLIP, 0, WIRE_UP - 0.03, 0, 0, 0)
  b.box(PAPER.w, PAPER.h, SHEET_T, b.rnd() < 0.5 ? SHEET.color : OLD_SHEET, 0, -PAPER.h / 2, 0, 0, 0)
  for (const { w, h, y } of FIGURE.parts) b.box(w, h, SHEET_T + 0.006, FIGURE.color, 0, y, 0, 0, 0)
  const { w, y, thick, color } = RING
  for (const s of [-1, 1]) b.box(w, thick, SHEET_T + 0.01, color, 0, y + (s * w) / 2 - thick / 2, 0, 0, 0), b.box(thick, w, SHEET_T + 0.01, color, (s * w) / 2, y - w / 2, 0, 0, 0)
  return b.geometry()
}
function holesGeometry(holes: readonly Hole[]) {
  const b = new Builder(3)
  // (Of two that lie over each other, neither flickers through the other.)
  holes.forEach(([x, y], i) => {
    const deep = SHEET_T + 0.014 + i * 0.0002
    b.box(HOLE.edge.w, HOLE.edge.w, deep, HOLE.edge.color, x, y - HOLE.edge.w / 2, 0, 0, 0)
    b.box(HOLE.w, HOLE.w, deep + 0.014, HOLE.color, x, y - HOLE.w / 2, 0, 0, 0)
  })
  return b.geometry()
}

type Sheet = { group: T.Group; holes: T.Mesh | null; paper: Paper; far: number }

export class PaperModel {
  readonly group = new T.Group()
  private sheets: Sheet[]

  constructor(
    private slot: number,
    private make: (g: T.BufferGeometry) => T.Mesh,
  ) {
    this.sheets = Array.from({ length: LANES }, (_, lane) => {
      const paper = newPaper(lane)
      const group = new T.Group()
      group.add(make(sheetGeometry(lane)))
      this.group.add(group)
      const sheet = { group, holes: null, paper, far: paper.far }
      this.place(sheet, lane)
      return sheet
    })
  }
  private place({ group, far }: Sheet, lane: number) {
    const { x, y, z } = paperAt(this.slot, lane, { far })
    group.position.set(x, y, z)
  }
  /** A lane's paper as it is now; `isAtOnce`: it is there already. */
  set(lane: number, paper: Paper, isAtOnce = false) {
    const sheet = this.sheets[lane]
    if (!sheet) return
    if (sheet.holes) sheet.group.remove(sheet.holes), sheet.holes.geometry.dispose()
    sheet.holes = paper.holes.length ? this.make(holesGeometry(paper.holes)) : null
    if (sheet.holes) sheet.group.add(sheet.holes)
    sheet.paper = paper
    if (isAtOnce) (sheet.far = paper.far), this.place(sheet, lane)
  }
  /** Where the middle of a lane's sheet is now. */
  at = (lane: number) => this.sheets[lane]?.group.position
  /** They run to where they are sent. */
  move(dt: number) {
    this.sheets.forEach((sheet, lane) => {
      const left = sheet.paper.far - sheet.far
      if (!left) return
      const by = left * (1 - Math.exp(-dt * RUN_K))
      sheet.far = Math.abs(left) < 0.01 ? sheet.paper.far : sheet.far + Math.sign(by) * Math.min(Math.abs(by), RUN_MOST * dt)
      this.place(sheet, lane)
    })
  }
}
