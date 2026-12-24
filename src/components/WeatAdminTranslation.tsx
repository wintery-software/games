import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldError } from '@/components/ui/field'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { EVERY_HOURS, type EveryHours, type Run, type Translation, type TranslationAct } from '@/weat/translation'

// The translating of the survival guide's new lines, on Weat's admin page (WeatAdminTips.tsx; worker/weatTranslator.ts):
// how many wait, when they are next translated, how often, how it last went, and the button to do it now.

const EVERY_TEXT = Object.fromEntries(EVERY_HOURS.map((h) => [h, !h ? '关闭' : h % 24 ? `每 ${h} 小时` : `每 ${h === 24 ? '24 小时' : `${h / 24} 天`}`])) as Record<EveryHours, string>
/** How soon it is looked at again: while it runs, and else (ms). */
const LOOK_RUNNING_MS = 1500
const LOOK_MS = 30_000

/** What there is of it now, and what to do with it; null until it is known, and for one who is no admin. `isOn`: someone is signed in. */
export function useTranslation(isOn: boolean) {
  const [now, setNow] = useState<Translation | null>(null)
  const [hasFailed, setHasFailed] = useState(false)
  /** How far this machine's clock is behind the server's (ms). */
  const behind = useRef(0)
  const ask = useCallback(async (act?: TranslationAct) => {
    const res = await fetch('/api/weat/translation', { cache: 'no-store', ...(act && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(act) }) }).catch(() => null)
    const got = res?.ok ? ((await res.json()) as Translation) : null
    if (got) behind.current = got.now - Date.now()
    if (got) setNow(got)
    if (act) setHasFailed(!got)
  }, [])
  const isRunning = !!now?.isRunning
  useEffect(() => {
    if (!isOn) return
    void ask()
    const timer = setInterval(() => void ask(), isRunning ? LOOK_RUNNING_MS : LOOK_MS)
    return () => clearInterval(timer)
  }, [ask, isOn, isRunning])
  return { now, hasFailed, ask, behind }
}
export type Translating = ReturnType<typeof useTranslation>

const two = (n: number) => `${n}`.padStart(2, '0')
/** How long it is until `at` (the server's time), each second. */
function Countdown({ at, behind }: { at: number; behind: Translating['behind'] }) {
  const [left, setLeft] = useState<number | null>(null)
  useEffect(() => {
    const look = () => setLeft(Math.max(0, Math.ceil((at - Date.now() - behind.current) / 1000)))
    look()
    const timer = setInterval(look, 1000)
    return () => clearInterval(timer)
  }, [at, behind])
  if (left === null) return null
  const days = Math.floor(left / 86_400)
  return `${days ? `${days} 天 ` : ''}${two(Math.floor(left / 3600) % 24)}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`
}

const atText = (at: number) => new Date(at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
const wentText = ({ done, failed }: Run) => (done || failed ? [done && `完成 ${done} 条`, failed && `失败 ${failed} 条`].filter(Boolean).join('，') : '无待翻译文案')

const Row = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex min-h-8 items-center justify-between gap-3">
    <dt className="text-muted-foreground">{name}</dt>
    <dd className="text-right tabular-nums">{children}</dd>
  </div>
)

export function WeatAdminTranslation({ now, hasFailed, ask, behind }: Translating) {
  if (!now) return null
  const { waiting, nextAt, everyHours, isRunning, last, hasKey } = now
  return (
    <Card>
      <CardHeader>
        <CardTitle>自动翻译</CardTitle>
        <CardAction>
          <Button type="button" disabled={isRunning || !waiting.length || !hasKey} onClick={() => void ask({ act: 'run' })}>
            {isRunning ? '正在翻译' : '立即翻译'}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!hasKey && <FieldError>未配置 Claude API 密钥</FieldError>}
        {hasFailed && <FieldError>操作失败</FieldError>}
        <dl className="flex flex-col gap-1">
          <Row name="待翻译">{waiting.length} 条</Row>
          <Row name="距离下一次批量自动翻译">{nextAt === null ? '已关闭' : <Countdown at={nextAt} behind={behind} />}</Row>
          <Row name="执行周期">
            <Select value={everyHours} items={EVERY_TEXT} onValueChange={(to) => to !== null && void ask({ act: 'schedule', everyHours: to })}>
              <SelectTrigger aria-label="执行周期" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {EVERY_HOURS.map((h) => (
                    <SelectItem key={h} value={h}>
                      {EVERY_TEXT[h]}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Row>
          <Row name="上次运行">{last ? `${atText(last.at)} · ${wentText(last)}` : '尚未运行'}</Row>
        </dl>
        {last?.trouble && hasKey && !!waiting.length && waiting.every((w) => !w.trouble) && <FieldError>{last.trouble}</FieldError>}
        {!!waiting.length && (
          <ul aria-label="待翻译" className="flex max-h-48 flex-col gap-2 overflow-y-auto overscroll-contain border-t pt-3">
            {waiting.map(({ text, trouble }) => (
              <li key={text} className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  {text}
                  {trouble && <span className="block text-destructive">{trouble}</span>}
                </span>
                <Badge variant={trouble ? 'destructive' : 'secondary'}>{trouble ? '失败' : '待翻译'}</Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
