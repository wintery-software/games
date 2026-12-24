// The letters in squares (styles/pixelText.css) made sharp: a square of one is a whole number of the screen's own pixels,
// and each line of them begins on a whole one. Their sizes follow from how many of its pixels the screen has to a CSS
// pixel, which changes as the page is zoomed or taken to another screen.

/** The fonts there are, by the squares a line of theirs is drawn for. */
type Drawn = 12 | 10 | 8
export type TextSize = { drawn: Drawn; px: number }
export type TextRole = 'large' | 'read' | 'note' | 'tiny' | 'key'

/** What each is to be near (px), and the fonts it may be written in, each with how much farther off it may be to be taken: the 12's are the clearest, and the 8's have room for figures alone. */
const ROLES: Record<TextRole, { px: number; fonts: readonly (readonly [Drawn, number])[] }> = {
  large: { px: 22, fonts: [[12, 0]] },
  read: { px: 15, fonts: [[12, 0], [10, 0.1]] },
  note: { px: 13, fonts: [[12, 0], [10, 0.2]] },
  tiny: { px: 11, fonts: [[8, 0], [12, 0], [10, 0]] },
  key: { px: 13, fonts: [[10, 0], [12, 0.05]] },
}
/** None is smaller (px). */
const LEAST_PX = 9
const NOTE_LEAST_PX = 11

/** The sizes on a screen with `dpr` of its pixels to a CSS pixel. */
export function textSizes(dpr: number): Record<TextRole, TextSize> {
  const nearest = (role: TextRole, least = LEAST_PX, most = Infinity) => {
    let best: (TextSize & { off: number }) | null = null
    for (const [drawn, far] of ROLES[role].fonts)
      for (let square = 1; square <= Math.ceil(4 * dpr); square++) {
        const px = (drawn * square) / dpr
        const off = Math.abs(Math.log(px / ROLES[role].px)) + far
        if (px >= least - 1e-6 && px <= most + 1e-6 && (!best || off < best.off - 1e-6)) best = { drawn, px, off }
      }
    return best && { drawn: best.drawn, px: best.px }
  }
  const read = nearest('read')!
  // (A note is never larger than what it is beside.)
  return { large: nearest('large')!, read, note: nearest('note', NOTE_LEAST_PX, read.px) ?? read, tiny: nearest('tiny')!, key: nearest('key')! }
}

/** A length (px) to the nearest whole pixel of the screen. */
export const wholePixel = (px: number) => Math.round(px * devicePixelRatio) / devicePixelRatio

/** What a canvas is written on with: its font, how large that is and how large a square of it (px). */
export type CanvasText = { font: string; px: number; square: number }
/** As the page has it in that role. */
export function canvasText(role: TextRole): CanvasText {
  const style = getComputedStyle(document.documentElement)
  const { drawn, px } = textSizes(devicePixelRatio)[role]
  return { font: `400 ${px}px ${style.getPropertyValue(`--pixel-${drawn}`)}`, px, square: px / drawn }
}

/** The letters of the page's language, all that its messages are written in: there before the game is shown. */
export function pixelFontsReady() {
  const style = getComputedStyle(document.documentElement)
  const families = new Set(['--pixel-12', '--pixel-10', '--pixel-8'].flatMap((name) => style.getPropertyValue(name).match(/"Pixel \d+ (?!common)[^"]+"/g) ?? []))
  return Promise.all([...families].map((family) => document.fonts.load(`16px ${family}`).catch(() => [])))
}

/** Writes the sizes on <html>, now and whenever the screen's pixels change; `onChange` then. */
function keepSizes(root: HTMLElement, onChange: () => void) {
  let query: MediaQueryList | null = null
  const write = () => {
    const sizes = textSizes(devicePixelRatio)
    for (const [role, { drawn, px }] of Object.entries(sizes)) {
      root.style.setProperty(`--${role}-size`, `${px}px`)
      root.style.setProperty(`--${role}-font`, `var(--pixel-${drawn})`)
    }
    root.style.setProperty('--letter-square', `${sizes.read.px / sizes.read.drawn}px`)
    query?.removeEventListener('change', changed)
    query = matchMedia(`(resolution: ${devicePixelRatio}dppx)`)
    query.addEventListener('change', changed)
  }
  const changed = () => (write(), onChange())
  write()
  return () => {
    query?.removeEventListener('change', changed)
    for (const role of Object.keys(ROLES)) root.style.removeProperty(`--${role}-size`), root.style.removeProperty(`--${role}-font`)
    root.style.removeProperty('--letter-square')
  }
}

/** What lies elsewhere at every moment (`data-moving`), and is put on whole pixels as it is moved; and what has letters of its own. */
const LEFT_OUT = '[data-moving], .weat .shadcn, svg, script, style'
/** What comes is laid out, and where it is to be, after so long (ms); what is still in motion, after no longer than so. */
const SETTLED_MS = 60
const MOVING_MS = 500
const PAGE_CHANGED_MS = 200

/**
 * Keeps the page's text on whole pixels of the screen, across (the browser itself does so down the page): what is in the
 * middle of its place, or shares it out, may begin at a part of one, and every upright stroke is then blurred at both its
 * sides. The letters being whole pixels wide, a text that changes stays where it was put; so only what comes to the page is
 * looked at, once, and all of it when the page's size changes. A dialog's title is made smaller, where it has no room.
 */
function keepOnPixels(root: HTMLElement) {
  const shifts = new WeakMap<Element, number>()
  const fit = (title: HTMLElement) => {
    title.removeAttribute('data-long')
    if (title.scrollWidth > title.clientWidth + 1) title.setAttribute('data-long', '')
  }
  const settle = (parts: readonly HTMLElement[]) => {
    for (const part of parts) for (const title of [...(part.matches('[data-slot=dialog-title]') ? [part] : []), ...part.querySelectorAll<HTMLElement>('[data-slot=dialog-title]')]) fit(title)
    // All is measured first, and only then moved: the page is laid out once.
    const moved = new Map<Element, number>()
    const range = document.createRange()
    // (One part may lie in another.)
    const seen = new Set<Element>()
    for (const part of parts) {
      if (part.closest(LEFT_OUT)) continue
      const texts = document.createTreeWalker(part, NodeFilter.SHOW_TEXT)
      for (let text = texts.nextNode() as Text | null; text; text = texts.nextNode() as Text | null) {
        const e = text.parentElement!
        if (seen.has(e) || !text.data.trim() || e.closest(LEFT_OUT)) continue
        seen.add(e)
        range.selectNodeContents(text)
        const box = range.getClientRects()[0]
        if (!box?.width) continue
        const was = shifts.get(e) ?? 0
        let x = box.left - was
        for (let up = e.parentElement; up; up = up.parentElement) x += moved.get(up) ?? 0
        const by = wholePixel(x) - x
        const now = Math.abs(by * devicePixelRatio) < 0.05 ? 0 : by
        if (now !== was) moved.set(e, now - was), shifts.set(e, now)
      }
    }
    const styles = [...moved.keys()].map((e) => {
      const { display, position, translate, left } = getComputedStyle(e)
      const isOut = position === 'absolute' || position === 'fixed'
      return { e: e as HTMLElement, isOut, isLine: display === 'inline', isFree: translate === 'none' || !!(e as HTMLElement).style.translate, isStill: position === 'static' || (position === 'relative' && (left === 'auto' || !!(e as HTMLElement).style.left)) }
    })
    for (const { e, isOut, isLine, isFree, isStill } of styles) {
      const to = shifts.get(e) ? `${shifts.get(e)}px` : ''
      if (isLine && isStill) (e.style.position = to && 'relative'), (e.style.left = to)
      else if (!isLine && isFree) e.style.translate = to
      // (Set in the middle by its `translate`.)
      else if (isOut) e.style.marginLeft = to
      else shifts.delete(e)
    }
  }

  let come = new Set<HTMLElement>()
  let timer: ReturnType<typeof setTimeout> | null = null
  const look = () => {
    timer = null
    const parts = [...come].filter((e) => e.isConnected)
    come = new Set()
    const still: HTMLElement[] = []
    for (const part of parts) {
      const motions = part.getAnimations({ subtree: true })
      if (!motions.length) still.push(part)
      else void Promise.race([Promise.allSettled(motions.map((m) => m.finished)), new Promise((r) => setTimeout(r, MOVING_MS))]).then(() => part.isConnected && settle([part]))
    }
    if (still.length) settle(still)
  }
  const add = (e: HTMLElement) => {
    come.add(e)
    timer ??= setTimeout(look, SETTLED_MS)
  }
  const seen = new MutationObserver((changes) => {
    for (const { type, target, addedNodes } of changes) {
      if (type === 'characterData') {
        const title = target.parentElement?.closest<HTMLElement>('[data-slot=dialog-title]')
        if (title) add(title)
        continue
      }
      if (!addedNodes.length || (target as Element).closest(LEFT_OUT)) continue
      for (const node of addedNodes) node instanceof HTMLElement ? add(node) : node instanceof Text && add(target as HTMLElement)
    }
  })
  seen.observe(root, { childList: true, characterData: true, subtree: true })

  let resized: ReturnType<typeof setTimeout> | undefined
  const all = () => {
    clearTimeout(resized)
    resized = setTimeout(() => add(root), PAGE_CHANGED_MS)
  }
  addEventListener('resize', all)
  add(root)
  return {
    all,
    stop: () => {
      seen.disconnect()
      removeEventListener('resize', all)
      clearTimeout(resized)
      if (timer) clearTimeout(timer)
    },
  }
}

/** Letters in squares for the page, while it is Weat's; undone by what it returns. */
export function writeInPixels() {
  const kept = keepOnPixels(document.body)
  const undo = keepSizes(document.documentElement, kept.all)
  return () => (kept.stop(), undo())
}
