// A scene says here when it has first drawn: the loading screen waits for the first screen's scenes
// (boot.ts), and a screen made under a launch's black comes up then (App.tsx, which knows the scene
// by its canvas).

const drawn = new WeakSet<object>()

/** `canvas` (or another element that draws the scene: a Flash game's player) has drawn its scene (or, without one, there is nothing to wait for). Said once for each. */
export function sceneReady(canvas?: Element) {
  const who = canvas ?? window
  if (drawn.has(who)) return
  drawn.add(who)
  performance.mark('scene-ready')
  dispatchEvent(new CustomEvent('scene-ready', { detail: canvas }))
}
