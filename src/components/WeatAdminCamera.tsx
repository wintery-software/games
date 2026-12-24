import { lazy, Suspense, useState } from 'react'

import { Slider } from '@/components/ui/slider'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { DraftActions, useDraft, WithDraft } from '@/components/WeatAdminDraft'
import { Part, ValueButton } from '@/components/WeatAdminParts'
import { EVERYWHERE, VIEW_ENDS, type ViewEnd } from '@/weat/economy'
import { fieldOf } from '@/weat/economyFields'
import { shownIn } from '@/weat/zoom'

// How near and how far the world may be seen from (weat/zoom.ts), on Weat's admin page (WeatAdmin.tsx): each drawn along a
// slider, and beside them the game itself as it is seen from there, on a screen of each shape.

const WeatAdminCameraPreview = lazy(() => import('@/components/WeatAdminCameraPreview'))

const END_NAMES: Record<ViewEnd, string> = { 'view/nearest': '最近', 'view/farthest': '最远' }
const STEP = 0.5
const SCREENS = { computer: { name: '电脑', w: 1920, h: 1080 }, sideways: { name: '手机横屏', w: 852, h: 393 }, upright: { name: '手机竖屏', w: 393, h: 852 } } as const
type Screen = keyof typeof SCREENS
/** (As much is seen on every screen that is wider than high.) */
const SHAPES = [{ name: '电脑、手机横屏', of: 'computer' }, { name: '手机竖屏', of: 'upright' }] as const
/** The picture is no taller than this (px), nor than the most of a phone held sideways. */
const PICTURE_H = 560
const metres = (v: number) => `${+v.toFixed(1)} 米`

export const WeatAdminCamera = () => <WithDraft>{() => <Camera />}</WithDraft>
function Camera() {
  const { at, set } = useDraft()
  const [end, setEnd] = useState<ViewEnd>('view/farthest')
  const [screen, setScreen] = useState<Screen>('computer')
  const seen = (of: ViewEnd) => at(EVERYWHERE, of)!
  const { w, h } = SCREENS[screen]
  const { wide, high } = shownIn(SCREENS[screen], seen(end))
  return (
    <>
      <DraftActions />
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Part name="缩放范围">
          {VIEW_ENDS.map((of) => {
            const { name, min, max } = fieldOf(of)
            return (
              <div key={of} className="grid grid-cols-[auto_minmax(0,1fr)_6rem] items-center gap-4">
                <span className="font-medium">{END_NAMES[of]}</span>
                <Slider
                  aria-label={name}
                  min={min}
                  max={max}
                  step={STEP}
                  value={[seen(of)]}
                  onValueChange={(v) => {
                    setEnd(of)
                    set(EVERYWHERE, of, (v as number[])[0])
                  }}
                />
                <div className="justify-self-end">
                  <ValueButton place={EVERYWHERE} item={of} name={name!} />
                </div>
              </div>
            )
          })}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-0!">画面高度</TableHead>
                {VIEW_ENDS.map((of) => (
                  <TableHead key={of} className="text-right last:pr-0!">
                    {END_NAMES[of]}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {SHAPES.flatMap(({ name, of: s }) =>
                [false, true].map((isDriving) => (
                  <TableRow key={`${s}${isDriving}`}>
                    <TableCell className="pl-0!">
                      {name} · {isDriving ? '驾驶' : '步行'}
                    </TableCell>
                    {VIEW_ENDS.map((of) => (
                      <TableCell key={of} className="text-right tabular-nums last:pr-0!">
                        {metres(shownIn(SCREENS[s], seen(of), isDriving).high)}
                      </TableCell>
                    ))}
                  </TableRow>
                )),
              )}
            </TableBody>
          </Table>
        </Part>
        <Part
          name="游戏内预览"
          action={
            <ToggleGroup variant="outline" size="sm" spacing={0} aria-label="镜头" value={[end]} onValueChange={([to]) => to && setEnd(to as ViewEnd)}>
              {VIEW_ENDS.map((of) => (
                <ToggleGroupItem key={of} value={of}>
                  {END_NAMES[of]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          }
        >
          <ToggleGroup variant="outline" size="sm" spacing={0} aria-label="屏幕" value={[screen]} onValueChange={([to]) => to && setScreen(to as Screen)}>
            {(Object.keys(SCREENS) as Screen[]).map((s) => (
              <ToggleGroupItem key={s} value={s}>
                {SCREENS[s].name}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="mx-auto w-full" style={{ aspectRatio: `${w} / ${h}`, maxWidth: `calc(min(${PICTURE_H}px, 80dvh) * ${w / h})` }}>
            <Suspense fallback={null}>
              <WeatAdminCameraPreview wide={wide} high={metres(high)} />
            </Suspense>
          </div>
        </Part>
      </div>
    </>
  )
}
