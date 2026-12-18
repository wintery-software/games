import { useEffect, useState } from 'react'
import { Delete02Icon, Edit02Icon, FilterHorizontalIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import GameBase from '@/components/GameBase'
import { GlassButton, GlassCard } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassMenu, GlassMenuContent, GlassMenuGroup, GlassMenuLabel, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { go } from '@/components/nav'
import { sceneReady } from '@/layouts/curtain'
import { notify } from '@/components/status'
import { WORLDS } from '@/puzzles/anycube/worlds'
import { type Listed, type Sort, PAGE, listLevels, unpublish } from '@/puzzles/anycube/workshop/api'

// anycube's workshop (创意工坊): the levels players have published, newest first, most played first, or the
// player's own, a page at a time; one picked is played (AnycubeWorkshopPlay.tsx). The editor
// (AnycubeWorkshopEditor.tsx) is a button at the foot.

const SORTS: { value: Sort; label: string }[] = [
  { value: 'new', label: '最新' },
  { value: 'plays', label: '最多游玩' },
  { value: 'rated', label: '最高评分' },
  { value: 'mine', label: '我的发布' },
]

export default function AnycubeWorkshop() {
  const [sort, setSort] = useState<Sort>('new')
  /** The levels listed so far (null: still on their way), and whether there may be more. */
  const [levels, setLevels] = useState<Listed[] | null>(null)
  const [more, setMore] = useState(false)
  const [failed, setFailed] = useState(false)
  const [deleting, setDeleting] = useState<Listed | null>(null)
  // (No scene here: the loading screen waits for none.)
  useEffect(() => sceneReady(), [])

  useEffect(() => {
    let live = true
    setLevels(null)
    setFailed(false)
    void listLevels(sort).then((l) => {
      if (!live) return
      setFailed(!l)
      setLevels(l ?? [])
      setMore((l?.length ?? 0) === PAGE)
    })
    return () => {
      live = false
    }
  }, [sort])
  const loadMore = async () => {
    if (!levels) return
    const l = await listLevels(sort, Math.floor(levels.length / PAGE))
    if (!l) return notify('加载失败')
    setLevels([...levels, ...l])
    setMore(l.length === PAGE)
  }

  const sortSelect = (
    <GlassSelect label="排序" className="!w-40 gap-0 [&>:first-child]:sr-only" options={SORTS} value={sort} onValueChange={(v) => v && setSort(v as Sort)} />
  )
  const sortMenu = (
    <GlassMenu>
      <GlassMenuTrigger aria-label={`排序 ${SORTS.find((s) => s.value === sort)!.label}`} className="w-12 px-0">
        <HugeiconsIcon icon={FilterHorizontalIcon} />
      </GlassMenuTrigger>
      <GlassMenuContent side="right" align="center">
        <GlassMenuGroup>
          <GlassMenuLabel>排序</GlassMenuLabel>
          <GlassMenuRadioGroup value={sort} onValueChange={(v) => v && setSort(v as Sort)}>
            {SORTS.map((s) => (
              <GlassMenuRadioItem key={s.value} value={s.value} closeOnSelect>
                {s.label}
              </GlassMenuRadioItem>
            ))}
          </GlassMenuRadioGroup>
        </GlassMenuGroup>
      </GlassMenuContent>
    </GlassMenu>
  )
  const edit = <GlassButton size="lg" material="clear" className="w-12 !px-0" icon={<HugeiconsIcon icon={Edit02Icon} />} aria-label="关卡编辑器" onClick={() => go('/puzzles/anycube/workshop/edit/')} />

  return (
    <GameBase inGame={null} top={{ upright: sortSelect, sideways: sortMenu }} bottom={{ upright: edit, sideways: edit }}>
      <div className="relative h-dvh overflow-hidden bg-black">
        {/* (The list runs on under the bars, seen through their glass, not cut off at their edges.) */}
        <div className="absolute inset-0 overflow-y-auto px-[max(4vw,16px)] pt-[calc(var(--bar)+8px)] pb-[calc(var(--foot,0px)+8px)] landscape-phone:pr-[calc(var(--end)+8px)] landscape-phone:pl-[calc(var(--side)+8px)] landscape-phone:pt-[max(8px,env(safe-area-inset-top))] landscape-phone:pb-[max(8px,env(safe-area-inset-bottom))]">
          <ul className="mx-auto flex max-w-xl flex-col gap-2 py-1">
            {levels?.map((l) => (
              <li key={l.id} className="flex items-center gap-2">
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => go(`/puzzles/anycube/workshop/play/?id=${l.id}`)}>
                  <GlassCard className="flex flex-col gap-0.5 rounded-[20px] px-4 py-3">
                    <span className="truncate text-[17px] font-semibold">{l.name}</span>
                    <span className="truncate text-[13px] text-slate-300 tabular-nums">{`${l.maker} · ${WORLDS[l.world]?.name ?? ''} · ${l.fewest} 步 · 游玩 ${l.plays} 次${l.stars === null ? '' : ` · ★ ${l.stars.toFixed(1)}`}`}</span>
                  </GlassCard>
                </button>
                {l.mine && <GlassButton size="md" material="clear" className="w-10 !px-0" icon={<HugeiconsIcon icon={Delete02Icon} />} aria-label={`撤下「${l.name}」`} onClick={() => setDeleting(l)} />}
              </li>
            ))}
          </ul>
          {levels && !levels.length && <p className="py-10 text-center text-[15px] text-slate-400">{failed ? '加载失败' : sort === 'mine' ? '还没有发布关卡' : '还没有关卡'}</p>}
          {more && (
            <div className="flex justify-center py-3">
              <GlassButton size="md" material="clear" onClick={() => void loadMore()}>
                更多
              </GlassButton>
            </div>
          )}
        </div>
      </div>
      <GlassDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <GlassDialogContent className="w-[min(92vw,360px)]">
          <GlassDialogTitle>{`从创意工坊撤下「${deleting?.name ?? ''}」？`}</GlassDialogTitle>
          <GlassDialogFooter>
            <GlassDialogClose>取消</GlassDialogClose>
            <GlassDialogClose
              variant="destructive"
              onClick={() => {
                const l = deleting!
                void unpublish(l.id).then((ok) => {
                  if (!ok) return notify('撤下失败')
                  setLevels((all) => all?.filter((o) => o.id !== l.id) ?? null)
                })
              }}
            >
              撤下
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </GameBase>
  )
}
