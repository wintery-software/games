/**
 * The dev panel and the development tools (?gpu, ?passes, ?off and the frame rate: post.ts, gpuTimer.ts,
 * devFps.ts): on the dev server, and on a local build made with PUBLIC_DEV_PANEL_ENABLED=1 (in .env, or set by the
 * phone test server's build), to tune and measure on a phone, which the dev server is slow for. Never on
 * the site itself: the deploys are built without it, and its address turns it off besides.
 */
export const DEV_PANEL_ENABLED =
  import.meta.env.DEV || (import.meta.env.PUBLIC_DEV_PANEL_ENABLED === '1' && typeof location !== 'undefined' && location.hostname !== 'games.wintery.io')
