// Sharing a link to an online room or table.

import { notify } from '@/components/status'
import { t } from '@/i18n'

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
  notify(t('shared.status.copied'))
}
