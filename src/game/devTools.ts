// The development tools (?gpu, ?passes, ?fps, ?off: post.ts, gpuTimer.ts, devFps.ts): on the dev server,
// and in a build made with PUBLIC_DEV_TOOLS=1, as the phone test server's is, to measure on a real phone.
// Never in the site's own build.
export const DEV_TOOLS = import.meta.env.DEV || import.meta.env.PUBLIC_DEV_TOOLS === '1'
