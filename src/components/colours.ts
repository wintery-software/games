// The interface's colours (styles/colours.css) for what is drawn on a canvas, which knows no classes.

const read = new Map<string, string>()

/** One of them, by its name there. (Read once: the page they are read on does not change its theme.) */
export function colourOf(name: string) {
  const kept = read.get(name)
  if (kept) return kept
  const colour = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim()
  // (None before the styles have come.)
  if (colour) read.set(name, colour)
  return colour
}
