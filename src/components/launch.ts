// Opening a game from a menu, as a console does: the game's icon comes forward to the middle of the
// screen and grows, the screen goes to black behind it, and the game is made under the black
// (App.tsx). The icon stays there until the game's scene has drawn, then goes on past the eye as the
// game comes up. Another menu is only gone to: no icon, no chord.

import { account, askToSignIn, isSignInSkipped } from '@/components/account'
import { canPlaySignedOut, go, SCREENS, screenOf } from '@/components/nav'
import { uiSound } from '@/components/uiSound'

/** Whether a launch is under way (one at a time). */
let busy = false

/** Opens `href` (false if another launch is under way). */
export function launch(href: string, from: HTMLElement | null) {
  if (busy) return false
  const screen = screenOf(new URL(href, location.href).pathname)
  if (!screen || !SCREENS[screen].game) {
    uiSound('move')
    go(href)
    return true
  }
  // Every game is played signed in: signed out, the sign-in first, and the game once it is done (or, for
  // a game played signed out too, once the sign-in is skipped; skipped once, it is not asked again).
  if (!account() && !(canPlaySignedOut(screen) && isSignInSkipped())) {
    askToSignIn(href, () => launch(href, from))
    return false
  }
  busy = true
  uiSound('confirm')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const veil = document.createElement('div')
  veil.style.cssText = 'position:fixed;inset:0;z-index:999;background:#000;opacity:0'
  document.body.append(veil)
  let icon: HTMLElement | null = null
  let wait = 260
  let mid = ''
  let ahead = ''
  if (from) {
    const r = from.getBoundingClientRect()
    icon = from.cloneNode(true) as HTMLElement
    icon.removeAttribute('data-nav')
    // (A copy of a canvas is blank: its picture is drawn into it again.)
    const from2 = from.querySelectorAll('canvas')
    icon.querySelectorAll('canvas').forEach((c, i) => c.getContext('2d')?.drawImage(from2[i], 0, 0))
    // Its picture at once, from the frame it is put on: decoded again (already in memory) without waiting.
    icon.querySelectorAll('img').forEach((img) => (img.decoding = 'sync'))
    icon.setAttribute('aria-hidden', 'true')
    icon.style.cssText += `;position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;margin:0;z-index:1000;pointer-events:none`
    document.body.append(icon)
    const to = `translate(${innerWidth / 2 - (r.left + r.width / 2)}px, ${innerHeight / 2 - (r.top + r.height / 2)}px)`
    const s = (Math.min(innerWidth, innerHeight) * 0.3) / r.width
    mid = `${to} scale(${s})`
    ahead = `${to} scale(${s * 1.6})`
    if (reduced) {
      // Without motion it is simply there, in the middle.
      icon.animate([{ transform: mid, opacity: 0 }, { transform: mid, opacity: 1 }], { duration: 240, fill: 'forwards' })
      veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, fill: 'forwards' })
    } else {
      // To the middle, growing, as the screen goes black behind it; and there it waits for the game.
      icon.animate([{ transform: 'none' }, { transform: mid }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' })
      veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 560, delay: 120, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' })
      wait = 680
    }
  } else veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, fill: 'forwards' })
  const done = new Promise<void>((r) => window.setTimeout(r, wait))
  let lifted = false
  const lift = () => {
    if (lifted) return
    lifted = true
    busy = false
    if (icon) {
      const gone = icon
      // On past the eye (or, without motion, away where it is) as the game comes up.
      const away = reduced ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: mid, opacity: 1, filter: 'blur(0px)' }, { transform: ahead, opacity: 0, filter: 'blur(12px)' }]
      gone.animate(away, { duration: reduced ? 240 : 420, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' }).onfinish = () => gone.remove()
    }
    veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, easing: 'ease-out', fill: 'forwards' }).onfinish = () => veil.remove()
  }
  // The game is made once the icon is on the screen: making it holds the page for a while, and the
  // icon would wait for it. Its motion, once started, runs on without the page.
  requestAnimationFrame(() => requestAnimationFrame(() => go(href, { done, lift })))
  return true
}
