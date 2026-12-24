import { type ReactNode, useContext, useEffect, useMemo, useState } from 'react'
import { cn } from 'cn'
import { Pause, Pencil, Play, Search } from 'lucide-react'

import { PageActions } from '@/components/AdminShell'
import { AskedPages, PageTurner, useAskedPages, usePages } from '@/components/Pages'
import { ALL_TIME, TimeRangePicker, useTimeRange } from '@/components/TimeRangePicker'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { assetName, AssetsContext, Confirmed, DIALOG, OpenTasks, type Sound, State, TaskList, useSounds, WishForm } from '@/components/WeatAdminAssets'
import { GearPicture } from '@/components/WeatAdminGoods'
import { Part } from '@/components/WeatAdminParts'
import { NotAdmin, NotLoaded } from '@/components/WeatAdminSection'
import ICON_SOURCE from '@/components/weatIcons.ts?raw'
import { timeText } from '@/shared/timeRange'
import { ASSET_KINDS, type AssetKind, assetsOf, type AssetsOver, ICON_GROUPS, type IconGroup, kindOf, OVER_PAGE, subjectOf } from '@/weat/assets'
import { GEAR_KINDS, type GearKind } from '@/weat/gear'
import { ICON_GROUP_KEYS, iconsOf, type WeatIcon } from '@/weat/iconList'
import { filesOf } from '@/weat/recordings'
import { gearGrouped, named } from '@/weat/say'

// The assets of Weat, on its admin page (WeatAdmin.tsx): the tasks there are (WeatAdminAssets.tsx), and a library of all
// that may be made anew, each a way to ask for it. The icons are listed from where they are drawn (weat/iconList.ts).

export function WeatAdminAssets({ isOpen }: { isOpen: boolean }) {
  const { now, load } = useContext(AssetsContext)!
  const [tab, setTab] = useState('tasks')
  const time = useTimeRange(ALL_TIME)
  const over = useAskedPages<AssetsOver>('over', `/api/weat/assets/over?${time ? `time=${timeText(time)}` : ''}`, OVER_PAGE, isOpen)
  // (With each look at the tasks.)
  const { reload } = over
  useEffect(() => void (isOpen && now && reload()), [isOpen, now, reload])
  if (now === 'failed') return <NotLoaded onAgain={() => void load()} />
  if (!now) return null
  if (!now.canEdit) return <NotAdmin />
  return (
    <Tabs value={tab} onValueChange={(to) => setTab(to as string)} className="min-w-0 gap-4 lg:gap-6">
      {tab !== 'library' && (
        <PageActions>
          <TimeRangePicker offer={ALL_TIME} />
        </PageActions>
      )}
      <TabsList>
        <TabsTrigger value="tasks" className="sm:px-4">
          任务
        </TabsTrigger>
        <TabsTrigger value="over" className="sm:px-4">
          已结束
        </TabsTrigger>
        <TabsTrigger value="library" className="sm:px-4">
          素材库
        </TabsTrigger>
      </TabsList>
      <TabsContent value="tasks" className="flex flex-col gap-4 lg:gap-6">
        <OpenTasks {...now} over={over.answer} />
      </TabsContent>
      <TabsContent value="over" className="flex flex-col gap-4">
        <AskedPages of={over} none="暂无任务">
          {(tasks) => <TaskList tasks={tasks} />}
        </AskedPages>
      </TabsContent>
      <TabsContent value="library" className="flex flex-col gap-4 lg:gap-6">
        <Library />
      </TabsContent>
    </Tabs>
  )
}

// ── An icon ──

/** In squares of so many px. */
function IconPicture({ icon: { w, h, inks }, px }: { icon: WeatIcon; px: number }) {
  const paths = useMemo(() => {
    const all = new Map<string, string>()
    inks.forEach((ink, i) => ink && all.set(ink, `${all.get(ink) ?? ''}M${i % w} ${Math.floor(i / w)}h1v1h-1z`))
    return [...all]
  }, [inks, w])
  return (
    // (Its size as a style: a button gives the pictures in it one of its own.)
    <svg aria-hidden viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" className="shrink-0" style={{ width: w * px, height: h * px }}>
      {paths.map(([ink, d]) => (
        <path key={ink} style={{ fill: ink }} d={d} />
      ))}
    </svg>
  )
}
/** Enlarged, by whole times what it is in the game, to about so many px; and as it is there. */
const TwoSizes = ({ icon, most }: { icon: WeatIcon; most: number }) => (
  <span className="flex items-center justify-center gap-4">
    <IconPicture icon={icon} px={icon.px * Math.max(2, Math.floor(most / (Math.max(icon.w, icon.h) * icon.px)))} />
    <IconPicture icon={icon} px={icon.px} />
  </span>
)

/** The screens' own code, looked through for what shows an icon: on a test server alone. */
const SCREENS = import.meta.env.DEV || import.meta.env.PUBLIC_DEV_PANEL_ENABLED === '1' ? import.meta.glob<string>(['/src/components/Weat*.tsx', '/src/components/{BarBack,DialogHead,GameBase,NewVersion,Pad,PanesDialog,RefreshPage,ReportProblem,SettingsPanel,SettingsRows,TextEntry}.tsx', '!/src/components/Weat{Admin,Dev}*.tsx'], { query: '?raw', import: 'default' }) : {}
/** Which files show an icon of the interface. */
function useShownIn(name: string | null) {
  const [files, setFiles] = useState<readonly string[]>([])
  useEffect(() => {
    if (!name) return
    let isGone = false
    void Promise.all(Object.entries(SCREENS).map(async ([file, load]) => ((await load()).includes(name) ? [file.split('/').pop()!] : []))).then((all) => isGone || setFiles(all.flat()))
    return () => void (isGone = true)
  }, [name])
  return files
}

// ── The library ──

/** `about`: what else it is known by. `group`: what it is listed under. */
type Shown = { asset: string; name: string; group: string; about?: string; icon?: WeatIcon; gear?: GearKind; sound?: Sound }

function useLibrary(kind: AssetKind): readonly Shown[] {
  const sounds = useSounds()
  return useMemo(() => {
    const group = ASSET_KINDS[kind]
    if (kind === 'icon') {
      // (Those of one name together, though they are drawn in several places.)
      const groups = Map.groupBy(ICON_GROUP_KEYS, (g) => ICON_GROUPS[g].name)
      return [...groups].flatMap(([group, keys]) => named(keys.flatMap((g) => iconsOf(g, ICON_SOURCE)), (icon) => icon.name).map((icon) => ({ asset: icon.asset, name: icon.name, group, icon })))
    }
    if (kind === 'sound') return named(Object.entries(sounds), ([id]) => id).map(([id, sound]) => ({ asset: `sound/${id}`, name: id, group, about: sound.when, sound }))
    const assets = assetsOf(GEAR_KINDS).filter((a) => kindOf(a) === kind)
    if (kind === 'gear') return gearGrouped(assets.map((a) => subjectOf(a) as GearKind)).flatMap(({ name: group, kinds }) => kinds.map((gear) => ({ asset: `gear/${gear}`, name: assetName(`gear/${gear}`), group, gear })))
    return named(assets, assetName).map((asset) => ({ asset, name: assetName(asset), group }))
  }, [kind, sounds])
}

const [PICTURES_PAGE, LIBRARY_PAGE] = [40, 20]
const KINDS = (Object.keys(ASSET_KINDS) as AssetKind[]).map((value) => ({ value, label: ASSET_KINDS[value] }))
function Library() {
  const [kind, setKind] = useState<AssetKind>('icon')
  const [words, setWords] = useState('')
  const [asked, setAsked] = useState<Shown | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const typed = words.trim().toLowerCase()
  const found = useLibrary(kind).filter((a) => [a.name, a.about, a.asset].some((w) => w?.toLowerCase().includes(typed)))
  const shown = usePages('library', found, kind === 'icon' || kind === 'gear' ? PICTURES_PAGE : LIBRARY_PAGE, `${kind}/${typed}`)
  const parts = [...Map.groupBy(shown.rows, (a) => a.group)]
  const ask = (a: Shown) => (setAsked(a), setIsOpen(true))
  return (
    <>
      <div className="flex gap-2">
        <Select value={kind} items={KINDS} onValueChange={(to) => to && setKind(to)}>
          <SelectTrigger aria-label="类别" className="w-32 shrink-0 sm:w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="shadcn">
            {KINDS.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <InputGroup className="sm:max-w-72">
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput aria-label="搜索素材" placeholder="搜索" value={words} onChange={(e) => setWords(e.target.value)} />
        </InputGroup>
      </div>
      {!shown.total && <p className="py-10 text-center text-sm text-muted-foreground">无符合条件的素材</p>}
      {parts.map(([name, all]) =>
        kind === 'icon' || kind === 'gear' ? (
          <Part key={name} name={name} action={<span className="text-sm text-muted-foreground tabular-nums">{found.filter((a) => a.group === name).length}</span>}>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
              {all.map((a) => (
                <li key={a.asset}>
                  <Button variant="outline" className="h-full w-full flex-col justify-between gap-2 p-2 font-normal whitespace-normal" onClick={() => ask(a)}>
                    <Ground className="h-20 w-full">{a.icon ? <TwoSizes icon={a.icon} most={56} /> : a.gear && <GearPicture kind={a.gear} className="size-14" />}</Ground>
                    <span className={cn('max-w-full text-center text-sm wrap-anywhere', a.asset.startsWith('icon/interface/') && 'font-mono text-xs')}>{a.name}</span>
                  </Button>
                </li>
              ))}
            </ul>
          </Part>
        ) : (
          <ItemGroup key={name} className="gap-2">
            {all.map((a) => (
              <Item key={a.asset} variant="outline" size="sm" role="listitem">
                <ItemContent className="min-w-0">
                  <ItemTitle className={cn('flex-wrap wrap-anywhere', a.sound && 'font-mono')}>
                    {a.name}
                    <Confirmed sound={a.sound} />
                  </ItemTitle>
                  {a.about && <ItemDescription>{a.about}</ItemDescription>}
                </ItemContent>
                <ItemActions>
                  {a.sound && <PlaySound id={a.name} sound={a.sound} />}
                  <Button variant="ghost" size="icon-sm" aria-label={`${a.name}：新增任务`} onClick={() => ask(a)}>
                    <Pencil />
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        ),
      )}
      <PageTurner of={shown} />
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent showCloseButton={false} className={DIALOG}>
          {asked && <Asked key={asked.asset} shown={asked} onDone={() => setIsOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  )
}
/** What a picture lies on: as dark as the game's own plates. */
const Ground = ({ className, children }: { className?: string; children: ReactNode }) => <span className={cn('dark flex items-center justify-center overflow-hidden rounded-lg bg-background text-foreground', className)}>{children}</span>

/** One of them, where it is used, and what is to become of it. */
function Asked({ shown: { asset, name, icon, gear, sound }, onDone }: { shown: Shown; onDone: () => void }) {
  const { now, send } = useContext(AssetsContext)!
  const group = icon && (subjectOf(asset).split('/')[0] as IconGroup)
  const files = useShownIn(group === 'interface' ? name : null)
  const open = now && now !== 'failed' && now.tasks.find((t) => t.asset === asset)
  return (
    <>
      <DialogTitle className="flex flex-wrap items-center gap-2 wrap-anywhere">
        {name}
        <Confirmed sound={sound} />
        {open && <State state={open.state} />}
      </DialogTitle>
      <WishForm name="制作要求" done="加入队列" first={open ? open.wish : ''} isIdle={!!open} onDone={async (wish) => (await send('', { assets: [asset], wish }, { reason: wish })) && (onDone(), true)}>
        {(icon || gear) && <Ground className="h-48 landscape-phone:h-28">{icon ? <TwoSizes icon={icon} most={132} /> : <GearPicture kind={gear!} className="size-32" />}</Ground>}
        {group && (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted-foreground">用于</dt>
            <dd>{ICON_GROUPS[group].where}</dd>
            {files.length > 0 && (
              <>
                <dt className="text-muted-foreground">文件</dt>
                <dd className="font-mono wrap-anywhere">{files.join('、')}</dd>
              </>
            )}
            <dt className="text-muted-foreground">实际尺寸</dt>
            <dd className="tabular-nums">{`${icon!.w * icon!.px} × ${icon!.h * icon!.px} 像素`}</dd>
          </dl>
        )}
      </WishForm>
    </>
  )
}

/** Its first take, heard. */
function PlaySound({ id, sound }: { id: string; sound: Sound }) {
  const [audio, setAudio] = useState<HTMLAudioElement | null>(null)
  useEffect(() => () => audio?.pause(), [audio])
  const play = () => {
    if (audio) return setAudio(null)
    const it = new Audio(`/assets/sounds/${filesOf(id, sound)[0]}`)
    it.onended = it.onerror = () => setAudio(null)
    setAudio(it)
    void it.play().catch(() => setAudio(null))
  }
  return (
    <Button variant="ghost" size="icon-sm" aria-label={`${id}：${audio ? '停止' : '播放'}`} onClick={play}>
      {audio ? <Pause /> : <Play />}
    </Button>
  )
}
