import { useEffect, useState } from 'react'
import { ArrowLeft01Icon, RepeatIcon, StarIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { ACCENT } from '@/components/accent'
import Anycube from '@/components/Anycube'
import { GlassButton } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { go } from '@/components/nav'
import { notify } from '@/components/status'
import type { Course } from '@/puzzles/anycube/courses'
import type { Level } from '@/puzzles/anycube/game'
import { type Listed, fetchLevel, played, rateLevel } from '@/puzzles/anycube/workshop/api'
import { toLevel } from '@/puzzles/anycube/workshop/draft'
import { loadDrafts } from '@/puzzles/anycube/workshop/store'

// One level of the workshop's played, as Anycube plays its own: a published one (?id=, from the workshop's list),
// or a draft tried from the editor (?draft=). A course one level long, kept nowhere. A draft passed, back to the
// editor; a published level passed, a card to give it stars, play it again or go back to the list.

const LIST = '/puzzles/anycube/workshop/'

/** A course of one level. */
const courseOf = (name: string, level: Level, world: number, back: string, onPassed?: Course['onPassed']): Course => ({
  id: 'workshop',
  name,
  levels: [level],
  key: null,
  chapters: [{ world, count: 1 }],
  turnFrom: 0,
  isBasicsTaught: true,
  hasLessons: false,
  back,
  baked: null,
  onPassed,
})

type Published = Listed & { myStars: number | null }

export default function AnycubeWorkshopPlay() {
  const [course, setCourse] = useState<Course | null>(() => {
    const id = new URLSearchParams(location.search).get('draft')
    const d = id ? loadDrafts().find((o) => o.id === id) : null
    return d ? courseOf(d.name, toLevel(d), d.world, `/puzzles/anycube/workshop/edit/?id=${d.id}`) : null
  })
  const [level, setLevel] = useState<Published | null>(null)
  // The moves the level was won in (the card open), and how many goes it has had: a new go, a new game.
  const [won, setWon] = useState<number | null>(null)
  const [goes, setGoes] = useState(0)
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const id = q.get('id')
    if (course) return
    if (!id) return go(q.has('draft') ? '/puzzles/anycube/workshop/edit/' : LIST)
    let live = true
    void fetchLevel(id).then((l) => {
      if (!live) return
      if (!l) {
        notify('关卡不存在')
        return go(LIST)
      }
      played(id, false)
      setLevel(l)
      setCourse(
        courseOf(l.name, l.level, l.world, LIST, (_, moves) => {
          played(id, true)
          setWon(moves)
          return true
        }),
      )
    })
    return () => {
      live = false
    }
  }, [course])
  const again = () => {
    setWon(null)
    if (level) played(level.id, false)
    setGoes((n) => n + 1)
  }
  const rate = async (stars: number) => {
    if (!level) return
    const was = level.myStars
    setLevel({ ...level, myStars: stars })
    const r = await rateLevel(level.id, stars)
    if (!r) {
      setLevel((l) => l && { ...l, myStars: was })
      notify('评分失败')
    } else setLevel((l) => l && { ...l, stars: r.stars, rated: r.rated })
  }
  return (
    <>
      {course ? <Anycube key={goes} course={course} /> : <div className="h-dvh bg-black" />}
      <GlassDialog open={won !== null && !!level} onOpenChange={(o) => !o && go(LIST)}>
        <GlassDialogContent className="w-[min(92vw,360px)]">
          <GlassDialogTitle>{level?.name}</GlassDialogTitle>
          <GlassDialogDescription className="tabular-nums">{level && `${level.maker} · 用了 ${won} 步 · 最少 ${level.fewest} 步`}</GlassDialogDescription>
          {level && !level.mine && (
            <div role="radiogroup" aria-label="评分" className="mt-4 flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => {
                const on = (level.myStars ?? 0) >= n
                return (
                  <GlassButton
                    key={n}
                    role="radio"
                    aria-checked={level.myStars === n}
                    aria-label={`${n} 星`}
                    size="lg"
                    material={on ? 'tinted' : 'clear'}
                    className={`w-12 !px-0 ${on ? ACCENT : ''}`}
                    icon={<HugeiconsIcon icon={StarIcon} />}
                    onClick={() => void rate(n)}
                  />
                )
              })}
            </div>
          )}
          <GlassDialogFooter>
            <GlassButton size="md" material="clear" icon={<HugeiconsIcon icon={ArrowLeft01Icon} />} iconPosition="start" onClick={() => go(LIST)}>
              返回
            </GlassButton>
            <GlassButton size="md" material="tinted" className={ACCENT} icon={<HugeiconsIcon icon={RepeatIcon} />} iconPosition="start" onClick={again}>
              再玩一次
            </GlassButton>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </>
  )
}
