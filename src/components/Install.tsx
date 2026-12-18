import { useEffect, useState, type ReactNode } from 'react'
import { AddSquareIcon, Download04Icon, Menu01Icon, MoreHorizontalIcon, Share03Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'


import { GlassButton } from '@/components/liquid-glass'
import { GlassPopover, GlassPopoverClose, GlassPopoverContent, GlassPopoverTitle, GlassPopoverTrigger } from '@/components/liquid-glass/glass-popover'

// Putting the site on the home screen as an app of its own (public/manifest.webmanifest, sw.js).
// Where the browser can install it (Chrome, Edge, and the Chromium browsers on Android), the button
// asks it to; Safari cannot be asked, so there the button tells how, and on an iPhone or iPad it
// tells once by itself. Nothing shows once it runs as the app, or where the browser offers nothing (an app
// already installed, which Chrome no longer offers, among them).

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

/** The browser's own install prompt, kept by Layout.astro from the moment it is offered (before this code runs). */
const offer = () => (window as { __installOffer?: InstallPrompt | null }).__installOffer ?? null
const heard = new Set<() => void>()
if (typeof window !== 'undefined') {
  addEventListener('install-offer', () => {
    for (const fn of heard) fn()
  })
  addEventListener('appinstalled', () => {
    ;(window as { __installOffer?: InstallPrompt | null }).__installOffer = null
    for (const fn of heard) fn()
  })
}

type Way = 'ask' | 'iphone' | 'ipad' | 'mac' | 'chrome-ios'

/**
 * How this browser adds the site, if it can and it is not already running as the app: Chrome on an
 * iPhone or iPad by Google's steps; Safari's are shown only from Safari 26 on, where they are written below: on a Mac, Safari 26 runs on macOS
 * Sonoma or later, which has "Add to Dock".
 */
function wayHere(): { way: Way; safari: number } | null {
  if (matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone) return null
  if (offer()) return { way: 'ask', safari: 0 }
  const ua = navigator.userAgent
  if (/CriOS\//.test(ua) && /iPhone|iPad|iPod/.test(ua)) return { way: 'chrome-ios', safari: 0 }
  if (!/Safari\//.test(ua) || /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|Chrome|Chromium|Edg|Firefox/.test(ua)) return null
  const safari = Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0)
  if (safari < 26) return null
  if (/iPhone|iPod/.test(ua)) return { way: 'iphone', safari }
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return { way: 'ipad', safari }
  if (/Macintosh/.test(ua)) return { way: 'mac', safari }
  return null
}

type Steps = { title: string; steps: [ReactNode, string][] }

/**
 * Apple's own steps, in Apple's own words (support.apple.com/zh-cn): the iPhone and iPad user guides'
 * "将网站图标添加到主屏幕", for iOS 26 and iOS 27, which name the "•••" button differently; and
 * "在 Mac 上使用 Safari 浏览器网页 App" (support.apple.com/zh-cn/104996).
 */
function stepsFor(way: Exclude<Way, 'ask'>, safari: number): Steps {
  const mark = (icon: typeof Share03Icon) => <HugeiconsIcon key="i" icon={icon} />
  if (way === 'iphone')
    return {
      title: '添加到主屏幕',
      steps: [
        [mark(MoreHorizontalIcon), `轻点“${safari >= 27 ? '页面菜单' : '更多'}”按钮，然后轻点“共享”。标签页布局为“底部”或“顶部”时，直接轻点“共享”按钮。`],
        [mark(AddSquareIcon), '向下滚动选项列表，轻点“添加到主屏幕”。'],
        [mark(Tick02Icon), '选取“作为网页 App 打开”，然后轻点“添加”。'],
      ],
    }
  // Google's "使用 Web 应用" for iPhone and iPad (support.google.com/chrome/answer/9658361), without
  // where it puts the share button, which moves between versions of Chrome.
  if (way === 'chrome-ios')
    return {
      title: '添加到主屏幕',
      steps: [
        [mark(Share03Icon), '点按“共享”图标。'],
        [mark(AddSquareIcon), '找到并点按“添加到主屏幕”。'],
        [mark(Tick02Icon), '确认网站详细信息，然后点按“添加”。'],
      ],
    }
  if (way === 'ipad')
    return {
      title: '添加到主屏幕',
      steps: [
        [mark(Share03Icon), `轻点“共享”按钮，然后轻点${safari >= 27 ? '“查看更多”' : '“更多”按钮'}。`],
        [mark(AddSquareIcon), '轻点“添加到主屏幕”。'],
        [mark(Tick02Icon), '打开“作为网页 App 打开”，然后轻点“添加”。'],
      ],
    }
  return {
    title: '添加到程序坞',
    steps: [
      [mark(Menu01Icon), '在菜单栏中选取“文件”>“添加到程序坞”。'],
      [mark(Tick02Icon), '点按“添加”。'],
    ],
  }
}

/** Set once the steps have shown by themselves, so they do not again. `install-told` was its name before. */
const TOLD_KEY = 'games:install-told'
const told = () => localStorage.getItem(TOLD_KEY) ?? localStorage.getItem('install-told')

export default function Install() {
  const [here, setHere] = useState<ReturnType<typeof wayHere>>(null)
  const way = here?.way ?? null
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const look = () => {
      const h = wayHere()
      setHere(h)
    }
    look()
    heard.add(look)
    return () => {
      heard.delete(look)
    }
  }, [])

  // On an iPhone or iPad, the steps once, a moment after the screen has come up (the loading screen gone, layouts/boot.ts).
  useEffect(() => {
    if ((way !== 'iphone' && way !== 'ipad' && way !== 'chrome-ios') || told()) return
    let t = 0
    const later = () => {
      t = window.setTimeout(() => {
        localStorage.setItem(TOLD_KEY, '1')
        setOpen(true)
      }, 1500)
    }
    if (window.__booted) later()
    else addEventListener('booted', later, { once: true })
    return () => {
      removeEventListener('booted', later)
      clearTimeout(t)
    }
  }, [way])

  if (!way) return null
  const icon = <HugeiconsIcon icon={Download04Icon} />
  if (way === 'ask') {
    const ask = async () => {
      const prompt = offer()
      if (!prompt) return
      await prompt.prompt()
      if ((await prompt.userChoice).outcome === 'accepted') setHere(null)
    }
    return (
      <GlassButton size="lg" material="clear" icon={icon} onClick={() => void ask()}>
        安装
      </GlassButton>
    )
  }
  const { title, steps } = stepsFor(way, here!.safari)
  return (
    <GlassPopover open={open} onOpenChange={setOpen} tempo="default">
      <GlassPopoverTrigger>
        {icon}
        安装
      </GlassPopoverTrigger>
      <GlassPopoverContent over="edge" side="bottom" align="end" className="w-80">
        <GlassPopoverTitle>{title}</GlassPopoverTitle>
        <ol className="flex flex-col gap-3 px-1">
          {steps.map(([mark, text], i) => (
            <li key={i} className="flex items-start gap-3 text-[15px] leading-snug">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-current/10 [&_svg]:size-4">{mark}</span>
              <span className="pt-[3px]">{text}</span>
            </li>
          ))}
        </ol>
        <GlassPopoverClose variant="solid">知道了</GlassPopoverClose>
      </GlassPopoverContent>
    </GlassPopover>
  )
}
