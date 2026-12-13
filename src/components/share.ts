// Sharing a link to an online room or table.

import { toast } from '@/components/liquid-glass/glass-toast'

/** The share sheet where there is one; else the link goes on the clipboard. */
export async function share(url: string) {
  if (navigator.share) {
    try {
      await navigator.share({ url })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  try {
    await navigator.clipboard.writeText(url)
  } catch {
    // No clipboard API off https (a LAN address in development): the old way.
    const t = document.createElement('textarea')
    t.value = url
    t.style.position = 'fixed'
    t.style.opacity = '0'
    document.body.append(t)
    t.select()
    document.execCommand('copy')
    t.remove()
  }
  toast('链接已复制', { duration: 2000 })
}
