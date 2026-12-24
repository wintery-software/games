/** What the last press was made with: a finger's drag stays the browser's own. */
let isMouse = false

/**
 * What makes a thing draggable, carrying `value` as `type`. The browser's own drag shows the system's arrow and hears no
 * `cursor` of the page's, so the mouse's is made here: a copy of the thing goes with it under the closed hand
 * (`data-dragging`, global.css), and what it is let go on hears an ordinary `drop`.
 */
export const draggedAs = (type: string, value: string) => ({
  draggable: true,
  onPointerDown: (e: React.PointerEvent) => void (isMouse = e.pointerType === 'mouse'),
  onDragStart: (e: React.DragEvent<HTMLElement>) => {
    e.dataTransfer.setData(type, value)
    e.dataTransfer.effectAllowed = 'move'
    if (!isMouse) return
    e.preventDefault()
    follow(e.currentTarget, e.clientX, e.clientY, type, value)
  },
})

function follow(el: HTMLElement, fromX: number, fromY: number, type: string, value: string) {
  const root = document.documentElement
  const { left, top, width, height } = el.getBoundingClientRect()
  const copy = el.cloneNode(true) as HTMLElement
  copy.inert = true
  Object.assign(copy.style, { position: 'fixed', left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, margin: '0', zIndex: '50', backgroundColor: 'var(--popover)', pointerEvents: 'none', transition: 'none' })
  // (Beside the thing's own screen, so that it looks the same and nothing it scrolls in cuts it off.)
  ;(el.closest('.shadcn') ?? document.body).append(copy)
  root.toggleAttribute('data-dragging', true)

  const ends = new AbortController()
  const { signal } = ends
  const end = () => {
    ends.abort()
    copy.remove()
    root.removeAttribute('data-dragging')
  }
  addEventListener('pointermove', (e) => (e.buttons & 1 ? void (copy.style.translate = `${e.clientX - fromX}px ${e.clientY - fromY}px`) : end()), { signal })
  addEventListener(
    'pointerup',
    (e) => {
      end()
      // (Let go over itself it is no press.)
      const noPress = (c: MouseEvent) => (c.stopPropagation(), c.preventDefault())
      addEventListener('click', noPress, { capture: true, once: true })
      setTimeout(() => removeEventListener('click', noPress, true))
      const dataTransfer = new DataTransfer()
      dataTransfer.setData(type, value)
      document.elementFromPoint(e.clientX, e.clientY)?.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }))
    },
    { signal },
  )
  addEventListener('pointercancel', end, { signal })
  addEventListener('blur', end, { signal })
  addEventListener('keydown', (e) => e.key === 'Escape' && (e.stopPropagation(), end()), { signal, capture: true })
}
