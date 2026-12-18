// A WebGL context given back to the browser, once the page has moved on from it: to lose one, the browser waits for the
// GPU to have done all it was asked for, its shaders still compiling too, and the page stands still meanwhile.

/** By then what showed it has closed (ms). */
const AFTER_MS = 800

export function release(lose: () => void) {
  setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(lose, { timeout: 2000 }) : lose()), AFTER_MS)
}

/** One with no renderer over it. */
export const releaseContext = (gl: WebGL2RenderingContext | null) => {
  if (gl) release(() => gl.getExtension('WEBGL_lose_context')?.loseContext())
}
