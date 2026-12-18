import { useEffect, useState } from 'react'

import Anycube from '@/components/Anycube'
import { go } from '@/components/nav'
import { notify } from '@/components/status'
import type { Course } from '@/puzzles/anycube/courses'
import type { Level } from '@/puzzles/anycube/game'
import { fetchLevel, played } from '@/puzzles/anycube/workshop/api'
import { toLevel } from '@/puzzles/anycube/workshop/draft'
import { loadDrafts } from '@/puzzles/anycube/workshop/store'

// One level of the workshop's played, as Anycube plays its own: a published one (?id=, from the workshop's list),
// or a draft tried from the editor (?draft=). A course one level long, kept nowhere; passed, back to where it came
// from.

/** A course of one level. */
const courseOf = (name: string, level: Level, world: number, back: string, onPassed?: () => void): Course => ({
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

export default function AnycubeWorkshopPlay() {
  const [course, setCourse] = useState<Course | null>(() => {
    const id = new URLSearchParams(location.search).get('draft')
    const d = id ? loadDrafts().find((o) => o.id === id) : null
    return d ? courseOf(d.name, toLevel(d), d.world, `/puzzles/anycube/workshop/edit/?id=${d.id}`) : null
  })
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const id = q.get('id')
    if (course) return
    if (!id) return go(q.has('draft') ? '/puzzles/anycube/workshop/edit/' : '/puzzles/anycube/workshop/')
    let live = true
    void fetchLevel(id).then((l) => {
      if (!live) return
      if (!l) {
        notify('关卡不存在')
        return go('/puzzles/anycube/workshop/')
      }
      played(id, false)
      setCourse(courseOf(l.name, l.level, l.world, '/puzzles/anycube/workshop/', () => played(id, true)))
    })
    return () => {
      live = false
    }
  }, [course])
  return course ? <Anycube course={course} /> : <div className="h-dvh bg-black" />
}
