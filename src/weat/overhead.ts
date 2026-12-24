// What is told over the head of whoever is near, an enemy or another player: their level, the number alone, and beside
// it their health as a bar, as the player's own are at the foot (the user's choice, 2026-12-24: as in Dota, with no word).
//
// One row for each, made once and written to only when what it tells has changed: from picture to picture it is only
// moved, by its transform (play.ts `putWord`), and nothing is laid out again. The bar is filled by a transform too.

import { BAR, FULL } from './style'

/** So near, it is told of everyone; farther off, only of one being hurt (m). */
export const OVERHEAD_R = 12
/** The room a row takes, with the longest number, and how far a name stands over it (px). */
const ROW_W_PX = 66
const ROW_H_PX = 14
export const NAME_UP_PX = 18

const ROW = 'flex items-center gap-1.5'
/** `data-hard`: far over the player's own. */
const LEVEL = 'text-[13px] font-semibold leading-none tabular-nums text-foreground data-hard:text-destructive [paint-order:stroke_fill] [-webkit-text-stroke:3px_var(--popover)]'
const HEALTH = `${BAR} h-1.5 w-10`
const LEFT = `h-full origin-left bg-danger ${FULL}`

const div = (className: string) => Object.assign(document.createElement('div'), { className })

/** `level`: none for what has none, as a car; `health`: how much is left, 0 to 1. */
export type Told = { level?: number; health: number; isHard?: boolean }

export class Overhead {
  private level = div(LEVEL)
  private bar = div(HEALTH)
  private left = div(LEFT)
  private told: Told = { health: 1 }

  /** In an element of the page's words, which is what is moved. */
  constructor(readonly at: HTMLElement) {
    this.bar.append(this.left)
    at.className += ` ${ROW}`
    at.append(this.bar)
  }

  tell({ level, health, isHard = false }: Told) {
    const was = this.told
    if (level !== was.level) {
      this.level.textContent = level === undefined ? '' : `${level}`
      if (level === undefined) this.level.remove()
      else this.at.prepend(this.level)
    }
    if (health !== was.health) this.left.style.transform = `scaleX(${Math.max(0, Math.min(1, health))})`
    if (isHard !== !!was.isHard) this.level.toggleAttribute('data-hard', isHard)
    this.told = { level, health, isHard }
  }

  /** Told only where there is room for it; of a player, or one being hurt (`isFirst`), the bar is there all the same. */
  show(isClear: boolean, isFirst: boolean) {
    this.level.classList.toggle('invisible', !isClear)
    this.bar.classList.toggle('invisible', !isClear && !isFirst)
  }

  remove() {
    this.at.remove()
  }
}

/** Those of a crowd that are told, where they stand on the page (px): players and the ones being hurt first (`isFirst`), then the nearest (`far`, m), none over another. */
export function clearOf<T extends { x: number; y: number; far: number; isFirst: boolean }>(rows: T[]): Set<T> {
  const clear: T[] = []
  for (const one of rows.sort((a, b) => Number(b.isFirst) - Number(a.isFirst) || a.far - b.far)) if (clear.every((o) => Math.abs(o.x - one.x) >= ROW_W_PX || Math.abs(o.y - one.y) >= ROW_H_PX)) clear.push(one)
  return new Set(clear)
}
