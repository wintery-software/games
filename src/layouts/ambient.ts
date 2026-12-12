// The page's ice-blue glow (Layout.astro's .ambient, styled in global.css) lies under everything, so
// the glass has something to bend. A 3D picture over the whole page hides it from sight, but not
// from the glass: the glass bends the page as it is laid out, not a canvas's picture (which it cannot
// read), so the glow would still show in it, blue in the back button at the top left where the glow
// is brightest. So it is put away while such a picture is up: counted, as two can be up at once (the
// home page keeps both rooms).

let holds = 0

/** Hides the page's glow until the returned function is called (by everyone who asked). */
export function hideAmbient() {
  const el = document.querySelector<HTMLElement>('.ambient')
  holds++
  if (el) el.style.visibility = 'hidden'
  let done = false
  return () => {
    if (done) return
    done = true
    holds--
    if (!holds && el) el.style.visibility = ''
  }
}
