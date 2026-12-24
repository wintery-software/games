import { type CSSProperties, type Dispatch, type ReactNode, type Ref, type RefObject, type SetStateAction, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { ArrowUpDoubleIcon, BulletIcon, ClapperboardIcon, DashboardSquare01Icon, FirstAidKitIcon, PunchIcon, Search01Icon } from '@hugeicons/core-free-icons'
import { cn } from 'cn'

import { Icon, SquareIcons } from '@/components/Icon'
import { ACCENT, CHOSEN } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { FloatingWindows, isEscapeLeft, useDock, useOfWindows, useWindows, WindowAside } from '@/components/FloatingWindow'
import { besideWindows, type Box } from '@/components/windowPlace'
import GameBase from '@/components/GameBase'
import {
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassDialog,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassSelect,
  GlassTextarea,
  Tip,
  TipGroup,
} from '@/components/kit'
import { useLandscapePhone, useMedia, useNarrow } from '@/components/layout'
import { useForcedLook } from '@/components/look'
import { go } from '@/components/nav'
import type { RefreshWhen } from '@/components/NewVersion'
import { usePad } from '@/components/Pad'
import RefreshDialog, { useRefreshPage } from '@/components/RefreshPage'
import { setSmallMapZoom, smallMapZoom } from '@/components/smallMapZoom'
import { notify, useReconnecting } from '@/components/status'
import { useCoarse } from '@/components/useCoarse'
import { useIsAdmin } from '@/components/useIsAdmin'
import { changeSettings, settingsNow, useSettings } from '@/components/useSettings'
import { useWeatPointers } from '@/components/useWeatPointers'
import { Chat, ChatButton, useChat } from '@/components/WeatChat'
import { Kills, useKills } from '@/components/WeatKills'
import { LessonsDialog } from '@/components/WeatLessons'
import { Guide, Minimap, WholeMap } from '@/components/WeatMap'
import { CodexDialog } from '@/components/WeatCodex'
import WeatDev from '@/components/WeatDev'
import { Navigator } from '@/components/WeatNavigation'
import { Fell } from '@/components/WeatFell'
import { Keyed } from '@/components/WeatKey'
import { LookDialog } from '@/components/WeatLook'
import { RefusedDialog } from '@/components/WeatRefused'
import { Opening } from '@/components/WeatOpening'
import { WeatPutOut } from '@/components/WeatPutOut'
import { PaperCard } from '@/components/WeatPaper'
import { WeatTip } from '@/components/WeatTip'
import { type Heard, WeatBust } from '@/components/WeatBust'
import { Coins } from '@/components/WeatCoins'
import { Menu, type MenuEntry } from '@/components/WeatMenu'
import { Details, HealthText, StaminaText } from '@/components/WeatDetails'
import { EffectIcons, healthFacts } from '@/components/WeatEffects'
import Loading from '@/components/WeatLoading'
import { Surgery } from '@/components/WeatSurgery'
import { PackBar, PackDialog, type PictureOf } from '@/components/WeatPack'
import { QUALITY_TEXT } from '@/components/weatQuality'
import { WEAT_ICONS } from '@/components/weatIcons'
import { keepNoFocus, placeLook, PLACES } from '@/components/weatPlace'
import { MateDialog, PlayerDialog } from '@/components/WeatPlayer'
import { SocialDialog, type SocialTab } from '@/components/WeatSocial'
import { Online, TeamPlates } from '@/components/WeatTeam'
import { JournalDialog, TasksNow } from '@/components/WeatTasks'
import { AtThing, ClaimDialog, PANELS, type PanelProps, ThingMenu } from '@/components/WeatRoom'
import { TimeRing } from '@/components/WeatRing'
import { StopUsing, useStopByMouse } from '@/components/WeatStop'
import { Scale } from '@/components/WeatScale'
import { WeatWhereabouts } from '@/components/WeatWhereabouts'
import { Readings, weatSettings } from '@/components/WeatSettings'
import { EndLifeDialog, SystemMenu } from '@/components/WeatSystemMenu'
import { WeatherNow } from '@/components/WeatWeather'
import { holdPreload } from '@/components/preload'
import { prepareUiSound } from '@/components/uiSound'
import { t } from '@/i18n'
import { DEV_PANEL_ENABLED } from '@/shared/devTools'
import type { DevConfig } from '@/shared/tunable'
import { keepPage } from '@/shared/keepPage'
import { isPostponed, keepPageWhile, newerNow, onNewer, refresh, refreshByItself, WEAT_VERSION } from '@/shared/newVersion'
import { type PadHold, type PadLayout, type PadPoint, STICK_DEFAULTS, type Way } from '@/shared/pad'
import { writeInPixels } from '@/shared/pixelText'
import { RULES } from '@/weat/day'
import { gunAt } from '@/weat/gear'
import { namePartsOf } from '@/weat/say'
import { healthLost, healthMost } from '@/weat/stats'
import { BIKE_ICONS, carIcon, STATUS_ICONS } from '@/weat/statusIcons'
import { levelOf, xpText } from '@/weat/attributes'
import { FIRST_AREA } from '@/weat/grid'
import { HOTBAR_KEY, type Item, itemName, keyOf, placeItem, readHotbar } from '@/weat/hotbar'
import { bagText, costOf, countOf, isMaterial, MATERIAL_KEYS, nameOf, PART_KEYS, type Shape, SHAPE_KEYS, SHAPES } from '@/weat/kinds'
import type { Own, PutOut } from '@/weat/net'
import { nextZoom } from '@/weat/mapZoom'
import { type Fallen, isPlayed, NOTHING, type Opened, PAPER_PIN, Play, type Shown, type TimedThing, type Trouble } from '@/weat/play'
import { OPENING_KEY } from '@/weat/opening'
import { CODE_MAX, type Example, EXAMPLES, GUIDE } from '@/weat/script'
import { SILENT } from '@/weat/hear'
import { askSpot, isAsking, setAsking } from '@/weat/spot'
import { breakOff, fetchSounds, hearFrom, hearFromCar, hushMutter, loadSounds, mutter, playSound, setAcoustics, setAround, setCars, setLevels, setRows, setVolume, slowSounds } from '@/weat/sound'
import { type BikeKind, BIKES } from '@/weat/bikes'
import { PANES, type PaneState } from '@/weat/carHarm'
import { BAR, FIGURE, FULL, GROUND, LABEL } from '@/weat/style'
import { AUTO_STEPS } from '@/weat/autoPicture'
import type { Fixture } from '@/weat/rooms'
import { shadowsOf } from '@/weat/stage'
import { rested, type Stamina } from '@/weat/stamina'
import { NO_TEAM } from '@/weat/teams'
import { NO_FRIENDS } from '@/shared/friends'
import { weatTuning } from '@/weat/tuning'
import { isGoing } from '@/weat/ring'
import { hush, say } from '@/weat/voice'

// Weat's screen: the world (weat/play.ts), full screen, and the controls over it. A finger or the mouse on the world
// itself uses what is in hand, one of the hotbar's nine; the stick, or the keyboard, walks.

const PAD: PadLayout = { stick: { ...STICK_DEFAULTS, ways: 8, runPx: 48 }, buttons: RULES.isBuildable ? ['jump'] : ['attack', 'jump'], buttonLayout: 'row', leastHoldMs: 0 }
/** With a gun in hand. */
const GUN_PAD: PadLayout = { ...PAD, buttons: ['fire', 'jump', 'reload', 'aim'] }
/** At the wheel of a car. */
const DRIVING_PAD: PadLayout = { ...PAD, buttons: ['brake', 'getOut'] }
/** The stick lies over the world: seen through, and what is beside its round is the world's to touch. */
const STICK = '!pointer-events-none *:pointer-events-auto [&_[data-slot=card]]:bg-shade/40'
/** Two fingers so soon after each other (ms) and so near (px) are one hand's, turning or zooming the picture, though one of them lands on the stick. */
const PAIR_MS = 100
const PAIR_PX = 200
type Landed = { id: number; x: number; y: number; at: number; on: EventTarget }
const isPair = (e: React.PointerEvent, o: Landed | null) => !!o && e.pointerType === 'touch' && e.timeStamp - o.at < PAIR_MS && Math.hypot(e.clientX - o.x, e.clientY - o.y) < PAIR_PX
const landedOf = (e: React.PointerEvent): Landed => ({ id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, on: e.target })
/** The stick lifted so soon (ms), and moved no farther (px, less than it takes to walk): a tap, for what is under it. */
const TAP_MS = 300
const TAP_PX = STICK_DEFAULTS.deadPx
/** How long the red of a blow takes to go, the heart to beat at it, and the picture to come out of the dark after a fall (ms). */
const HURT_MS = 700
const BEAT_MS = 380
const DAWN_MS = 600
/** And, before the player is up again, to go into it (ms). */
const DUSK_MS = 320
/** With a window at the right of a phone held sideways, the player is seen over the stick: so much of the height is its. */
const STICK_SHARE = 0.4
/** What is over the world goes out of sight as the player falls, and is back once they are up. */
const HIDING = 'transition-opacity duration-500 ease-out inert:opacity-0'
/** Under this much of all the health there can be, the edges are red. */
const LOW_HEALTH = 0.3
/** How long the name of the thing just taken in hand is shown (ms). */
const NAME_MS = 1600
/** How long the loading screen waits for a new player to say whether the page may know where they are (ms). */
const ASK_MOST_MS = 20_000
const EDGES = 'bg-[radial-gradient(ellipse_at_center,transparent_52%,color-mix(in_oklab,var(--struck)_75%,transparent)_100%)]'
const ROUND = 'w-12 !px-0'
/** Under the small map, and what hangs over its rim. */
const UNDER_MAP = 'top-[calc(var(--bar)+132px)] right-[max(4vw,20px,env(safe-area-inset-right))] max-sm:top-[calc(var(--bar)+96px)] landscape-phone:top-[calc(max(8px,env(safe-area-inset-top))+152px)] landscape-phone:right-[max(12px,env(safe-area-inset-right))]'
/** Held sideways, the nine: from the right edge lie the small map's bar (28 px), the small map (112 px), 11 px more of its compass, and a gap; what lies beside the nine (144 px) is 312 px from that edge. */
const BESIDE_MAP = 'right-[calc(max(12px,env(safe-area-inset-right))+160px)]'
/** Held sideways, what lies between the stick (12 px beside the column, 136 px wide) and the menu (144 px, beside the pad's buttons), 8 px clear of both. */
const BETWEEN =
  'bottom-[max(8px,env(safe-area-inset-bottom))] left-[calc(var(--side)+156px)] right-[calc(max(12px,env(safe-area-inset-right))+288px)] max-[720px]:right-[calc(max(12px,env(safe-area-inset-right))+272px)]'
/** The nine (432 px) in the middle, and at each side as much as the menu takes (288 px), with the gaps. */
const TIGHT = '(max-width: 1047.98px)'
const WAY: Record<Way, [number, number]> = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] }
/** How much nearer or farther a turn of the wheel is, to a pixel of it; a line of it (px), as some browsers count; and the most one turn counts for (px). */
const ZOOM_EACH_PX = 0.0016
const WHEEL_LINE_PX = 33
const WHEEL_PX_MAX = 120
/** Two fingers on a trackpad, told as a wheel with Ctrl, turn it so much less. */
const PINCH_TIMES = 6

/** The dev panel, a small button when shut: at the right, under the small map and the lines of who was killed, clear of what lies at the left; held sideways, over the menu, beside those lines; open, beside the small map, where it takes the screen's height. */
const DEV_AT =
  '[--dev-top:calc(var(--bar)+290px)] data-open:[--dev-top:calc(var(--bar)+184px)] right-[max(4vw,20px,env(safe-area-inset-right))] max-sm:[--dev-top:calc(var(--bar)+254px)] max-sm:data-open:[--dev-top:calc(var(--bar)+136px)] landscape-phone:[--dev-top:calc(100dvh-156px-env(safe-area-inset-bottom))] landscape-phone:right-[calc(max(12px,env(safe-area-inset-right))+225px)] landscape-phone:data-open:right-[calc(max(12px,env(safe-area-inset-right))+160px)] landscape-phone:data-open:[--dev-top:8px] max-sm:[body:has([data-chat])_&]:invisible landscape-phone:[body:has([data-chat])_&]:invisible'

/** What takes its time at a thing, by its name and its icon, in the ring there. */
const TIMED = {
  search: { name: 'weat.site.searching', icon: Search01Icon },
  treat: { name: 'weat.site.treatment', icon: FirstAidKitIcon },
} as const satisfies Record<TimedThing['does'], object>

/** The area played in: the birthplace; another only for a test (`?area=`). */
const areaOf = () => new URLSearchParams(location.search).get('area') ?? FIRST_AREA

/** All its tips take turns: from one thing to the next they show at once. */
export default function Weat() {
  return (
    <FloatingWindows places={WINDOW_PLACES}>
      <TipGroup>
        <SquareIcons value={WEAT_ICONS}>
          <Game />
        </SquareIcons>
      </TipGroup>
    </FloatingWindows>
  )
}
/** What sounds as a button does when it is pressed. */
const PRESSED_KINDS = 'button, a[href], [role="button"], [role="tab"], [role="radio"], [role="switch"], [role="option"], [role^="menuitem"]'
/** Where each window is until it is moved: at the sides, the player in sight between them. */
const WINDOW_PLACES = {
  thing: { x: 0, y: 0.5 },
  pack: { x: 1, y: 0.5 },
  player: { x: 0, y: 0.5 },
  codex: { x: 0, y: 0.5 },
  journal: { x: 0, y: 0.5 },
  lessons: { x: 0, y: 0.5 },
  settings: { x: 0, y: 0.5 },
  map: { x: 1, y: 0.5 },
  mate: { x: 0, y: 0.5 },
  social: { x: 0, y: 0.15 },
}

function Game() {
  // Never glass: the picture under the controls moves with every step. In squares, as the world is.
  useForcedLook('pixel')
  useWeatPointers()
  useLayoutEffect(() => {
    const root = document.documentElement
    root.classList.add('weat')
    const undoText = writeInPixels()
    return () => {
      undoText()
      root.classList.remove('weat')
    }
  }, [])
  const sideways = useLandscapePhone()
  const isNarrow = useNarrow() && !sideways
  /** No room at the foot for the menu beside the nine. */
  const isTight = useMedia(TIGHT) && !sideways
  const [settings] = useSettings()
  const volume = settings.effects ? settings.effectsVolume : 0
  useEffect(() => setVolume(volume), [volume])
  useEffect(() => setLevels(settings.soundVolumes), [settings.soundVolumes])
  const box = useRef<HTMLDivElement>(null)
  const clear = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const red = useRef<HTMLDivElement>(null)
  const dark = useRef<HTMLDivElement>(null)
  const heart = useRef<HTMLImageElement>(null)
  const stamina = useRef<HTMLDivElement>(null)
  const zoomed = useRef<() => void>(null)
  /** As last heard, for its tip. */
  const staminaNow = useRef(rested())
  const [play, setPlay] = useState<Play | null>(null)
  const [shown, setShown] = useState<Shown>({ isNew: false, paper: null, own: NOTHING, codex: [], isUp: true, isReady: false, count: 1, held: false, weather: null, using: null, isAsleep: false, timed: null, near: null, menu: null, drives: null, leads: null, claims: null, shows: {}, mates: new Map(), team: NO_TEAM, friends: NO_FRIENDS, picture: AUTO_STEPS[0], people: [] })
  const [slots, setSlots] = useState(() => readHotbar(localStorage.getItem(HOTBAR_KEY)))
  const [slotAt, setSlotAt] = useState(0)
  const hand = slots[slotAt]
  /** Of the nine, the one in hand. */
  const at = RULES.isBuildable ? slotAt : shown.own.hand
  const setAt = useCallback((slot: number) => (RULES.isBuildable ? setSlotAt(slot) : play?.takeInHand(slot)), [play])
  /** The shape the bag's materials are shown in: the one in hand's, or the last chosen. */
  const [lastShape, setLastShape] = useState<Shape>('block')
  const shape = hand.what === 'block' && isMaterial(hand.kind) ? hand.shape : lastShape
  const [isBagOpen, setIsBagOpen] = useState(false)
  const [isPlayerOpen, setIsPlayerOpen] = useState(false)
  const [isCodexOpen, setIsCodexOpen] = useState(false)
  const [isJournalOpen, setIsJournalOpen] = useState(false)
  const [isMapOpen, setIsMapOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  /** The menu Escape opens, and how the game is played, which is opened from it. */
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isLessonsOpen, setIsLessonsOpen] = useState(false)
  /** Asked whether they mean to end their life. */
  const [isEnding, setIsEnding] = useState(false)
  const OPENS: Record<Exclude<MenuEntry, 'social'>, Dispatch<SetStateAction<boolean>>> = { player: setIsPlayerOpen, pack: setIsBagOpen, journal: setIsJournalOpen, codex: setIsCodexOpen, settings: setIsSettingsOpen }
  /** Their friends, or who is in the world, to be asked into the team: which is open; and the one of the team whose screen is open. */
  const [social, setSocial] = useState<SocialTab | null>(null)
  /** Asked for again, it is shut. */
  const turnSocial = (tab: SocialTab) => setSocial((was) => (was === tab ? null : tab))
  const [mateAt, setMateAt] = useState<string | null>(null)
  const [isMateOpen, setIsMateOpen] = useState(false)
  const mate = mateAt === null ? undefined : shown.mates.get(mateAt)
  const chat = useChat()
  const { setIsOpen: setIsChatOpen, hear: hearChat } = chat
  // (Held sideways four are what there is room for, over the menu.)
  const { lines: kills, hear: hearKill } = useKills(sideways ? 4 : undefined)
  const isTouched = useCoarse()
  const [code, setCode] = useState<Opened | null>(null)
  const [fallen, setFallen] = useState<Fallen | null>(null)
  /** From the blow a player falls by until they are up again. */
  const [isFalling, setIsFalling] = useState(false)
  /** On their way up: into the dark first. */
  const [isRising, setIsRising] = useState(false)
  const [isReplaying, setIsReplaying] = useState(false)
  /** The thing in a room whose window is open: for as long as one stays by it (Play.opened). */
  const [used, setUsed] = useState<Fixture | null>(null)
  const { near } = shown
  const panelOf = (thing: Fixture | null) => (thing?.does ? PANELS[thing.does] : undefined)
  // (A fridge or a cupboard is heard to open, and to shut again.)
  useEffect(() => {
    if (!used || !play) return
    play.heardStore(used, true)
    return () => play.heardStore(used, false)
  }, [used, play])
  const [beside, usedPanel] = [panelOf(near), panelOf(used)]
  const isUsing = usedPanel?.is === 'dialog'
  /** Whoever serves them there, from its opening to its close; and who is told what they say. */
  const server = useMemo(() => (isUsing && used ? (play?.servedBy(used) ?? null) : null), [play, used, isUsing])
  const heard = useRef<Heard>({ on: null, last: null })
  /** Until the world round them is there to be seen, and they are in it; and while the loading screen goes. */
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingGone, setIsLoadingGone] = useState(false)
  /** It is there for one who is to be up again after a fall. */
  const [isAgain, setIsAgain] = useState(false)
  /** In a lift: nothing but it is there (play.ts, `riding`). */
  const leaving = useRef<() => unknown>(() => {})
  const [ride, setRide] = useState<'on' | 'out' | null>(null)
  const [trouble, setTrouble] = useState<Trouble | null>(null)
  const loaded = useRef<HTMLDivElement>(null)
  /** Told that they come in downtown, for they will not tell where they are. */
  useEffect(() => {
    if (!play) return
    play.isAtWindow = isUsing
    if (!isUsing) play.hushTalk()
  }, [play, isUsing])
  const [isRefused, setIsRefused] = useState(false)
  /** Before they are in the world for the first time; and, new here, before they are asked where they are. */
  const isChoosing = shown.isReady && (!shown.own.gender || !shown.own.look)
  /** On another device or page now: this one stands still. */
  const [outBy, setOutBy] = useState<PutOut | null>(null)
  /** How the crisis began: still to be shown to one who is new here; and shown now. */
  // (Shown to those not in the world yet: whoever has chosen a gender, and only their look is to be chosen, goes on without.)
  const [isOpeningDue, setIsOpeningDue] = useState(() => !localStorage.getItem(OPENING_KEY))
  const [isOpening, setIsOpening] = useState(false)
  /** Under the knife. */
  const { surgery } = shown.own
  const isAway = isFalling || !!ride || !!outBy || isOpening || !!surgery
  // (Windows cover nothing: the game goes on beside them.)
  const windows = useWindows()!
  const isBlocked = !!useOfWindows((all) => all.isBlocked)
  const isCovered = isLoading || isAway || isBlocked

  const closeAll = () => (setIsBagOpen(false), setIsPlayerOpen(false), setIsCodexOpen(false), setIsJournalOpen(false), setIsMapOpen(false), setSocial(null), setIsMateOpen(false), setIsMenuOpen(false), setIsLessonsOpen(false), setIsEnding(false), setIsChatOpen(false), setCode(null), setUsed(null))
  useEffect(() => {
    if (surgery) closeAll()
  }, [!surgery])
  useEffect(() => {
    const silence = () => (setAround(SILENT), setCars([]), setRows([]), setAcoustics(null), hush(), slowSounds(false))
    const made = new Play(
      canvas.current!,
      words.current!,
      {
        shown: (s) => setShown((was) => ({ ...was, ...s })),
        opened: (o) => {
          if (o.isRun && !o.error) {
            setCode(null)
            notify(t('weat.build.ran'))
          } else setCode(o)
        },
        said: (text) => notify(text),
        killed: hearKill,
        chat: hearChat,
        ear: hearFrom,
        sound: playSound,
        breakOff,
        mutter: (who, how) => {
          heard.current.last = { who, how, at: performance.now() }
          heard.current.on?.(who, how)
          mutter(who, how)
        },
        hush: hushMutter,
        acoustics: setAcoustics,
        around: setAround,
        say: (words) => {
          if (settingsNow().effects) say(words)
        },
        cars: setCars,
        rows: setRows,
        using: setUsed,
        moved: (isDark, { inMs = 0, isBack = false } = {}) => {
          dark.current?.getAnimations().forEach((a) => a.cancel())
          dark.current?.animate([{ opacity: isDark && inMs ? 0 : 1 }, { opacity: isDark ? 1 : 0 }], { duration: isDark ? inMs : DAWN_MS, easing: isDark ? 'ease-in' : 'ease-out', fill: 'forwards' })
          // (A new version: in the dark they are in anyway, once through a door or up again; not back after the link dropped, as it does with each new version: they are told of it, and choose. Nor as it only grows dark: the server has not let them through yet.)
          if (isDark && !inMs && !isBack) refreshByItself({ leave: () => made.leave() })
        },
        // (With every frame: written to the logo itself.)
        loading: (share, trouble) => {
          loaded.current?.style.setProperty('--loaded', `${share * 100}%`)
          loaded.current?.setAttribute('aria-valuenow', `${Math.round(share * 100)}`)
          setTrouble(trouble)
        },
        entered: () => (setIsLoading(false), fetchSounds()),
        rising: (is) => {
          setIsLoading(is)
          if (is) setIsLoadingGone(false), setIsAgain(true)
        },
        outdated: () => refreshByItself({ isNeeded: true }),
        putOut: (why) => {
          setOutBy(why)
          if (!why) return
          closeAll()
          setIsSettingsOpen(false)
          silence()
        },
        openingShown: (is) => {
          setIsOpening(is)
          if (is) return closeAll(), setIsSettingsOpen(false)
          localStorage.setItem(OPENING_KEY, '1')
          setIsOpeningDue(false)
        },
        riding: (ride) => {
          setRide(ride)
          // (The ride is a loading too: refreshed in place of it.)
          if (ride === 'on') refreshByItself({ leave: () => leaving.current() })
        },
        hurt: (damage) => {
          const deep = Math.min(1, 0.45 + damage / 90)
          red.current?.animate([{ opacity: deep }, { opacity: deep * 0.8, offset: 0.2 }, { opacity: 0 }], { duration: HURT_MS, easing: 'ease-out' })
          heart.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.6)' }, { transform: 'scale(1)' }], { duration: BEAT_MS, easing: 'ease-out' })
        },
        // (Many times a second: written to the bar itself.)
        stamina: (now) => {
          const { left, most, full, isTired } = (staminaNow.current = now)
          const share = `${(left / full) * 100}`
          stamina.current?.style.setProperty('--left', `${share}%`)
          stamina.current?.style.setProperty('--worn', `${100 - (most / full) * 100}%`)
          stamina.current?.toggleAttribute('data-tired', isTired)
          stamina.current?.setAttribute('aria-valuenow', `${Math.round(+share)}`)
        },
        fell: (f) => {
          setFallen(f)
          setIsRising(false)
          // (Behind the words the world goes on, and is heard, as it is.)
          if (f) slowSounds(false)
        },
        replaying: setIsReplaying,
        falling: (is) => {
          setIsFalling(is)
          slowSounds(is)
          if (is) closeAll()
        },
        camera: (mode, camera) => changeSettings({ [`${mode}Camera`]: camera }),
        zoomed: () => zoomed.current?.(),
      },
      areaOf(),
    )
    const el = box.current!
    const fit = () => made.resize(el.clientWidth, el.clientHeight)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    const unload = loadSounds()
    // (Nor is anything of the other games' fetched, or made, while this one is played.)
    const release = holdPreload()
    prepareUiSound()
    made.isOpeningDue = !localStorage.getItem(OPENING_KEY)
    made.start()
    setPlay(made)
    return () => {
      ro.disconnect()
      unload()
      release()
      silence()
      hearFrom(null)
      made.end()
    }
  }, [])

  // (What is pressed on the page is just heard; not the pad's, held to act in the game.)
  useEffect(() => {
    const pressed = ({ target }: MouseEvent) => {
      const on = target instanceof Element && target.closest(PRESSED_KINDS)
      if (on && !on.closest('[data-held], [aria-disabled="true"], [data-disabled]')) playSound('press', null)
    }
    document.addEventListener('click', pressed, true)
    return () => document.removeEventListener('click', pressed, true)
  }, [])

  const isInCar = !!shown.drives
  useEffect(() => (hearFromCar(isInCar), () => hearFromCar(false)), [isInCar])

  useEffect(() => {
    if (!play) return
    const el = clear.current!
    const tell = () => {
      const { left, top, right, bottom } = el.getBoundingClientRect()
      const page = box.current!.getBoundingClientRect()
      play.setClear({ left: left - page.left, top: top - page.top, right: page.right - right, bottom: page.bottom - bottom })
    }
    const ro = new ResizeObserver(tell)
    ro.observe(el)
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [play])

  useReconnecting(!shown.isUp)
  useEffect(() => {
    if (shown.held) notify(isTouched ? t('weat.hud.heldTouch') : <Keyed text={t('weat.hud.held')} />, 4000)
  }, [shown.held])
  useEffect(() => {
    if (play) Object.assign(play, { isAutoJump: settings.autoJump, isHeldToUse: settings.useBy === 'hold' }, RULES.isBuildable && { hand })
  }, [play, hand, settings.autoJump, settings.useBy])
  useStopByMouse(play, isGoing(shown.using))
  useEffect(() => play?.setCameras({ walking: settings.walkingCamera, driving: settings.drivingCamera }), [play, settings.walkingCamera, settings.drivingCamera])
  useEffect(() => play?.setPicture(settings.isPictureAuto ? null : { sharpness: settings.sharpness, shadows: shadowsOf(settings.shadows) }), [play, settings.isPictureAuto, settings.sharpness, settings.shadows])
  useEffect(() => localStorage.setItem(HOTBAR_KEY, JSON.stringify(slots)), [slots])
  useEffect(() => {
    play?.setCovered(isCovered)
  }, [play, isCovered])

  useEffect(() => {
    if (!play) return
    play.isKeyTaken = windows.takes
    windows.onEscape = () => play.closeMenu()
    windows.onDrag = (is) => void (play.isDrawnAfterPage = is)
  }, [play, windows])
  // On a phone the player is seen beside the window.
  const dock = useDock()
  const docked = useOfWindows((all) => (dock ? (all.all.at(-1)?.el ?? null) : null))
  // On a larger screen, clear of them: seen from the side of those that would cover them.
  const covered = useOfWindows((all) => (dock ? '' : JSON.stringify(all.all.flatMap((w) => w.box ?? []))))
  useEffect(() => {
    const boxes: Box[] = covered ? JSON.parse(covered) : []
    const by = boxes.length ? besideWindows(boxes, { w: innerWidth, h: innerHeight }) : null
    if (by === null) return
    play?.setBeside({ left: Math.max(0, by * 2), right: Math.max(0, -by * 2), top: 0, bottom: 0 })
    return () => play?.setBeside(null)
  }, [play, covered])
  useEffect(() => {
    if (!play || !docked) return
    const tell = () => {
      const page = box.current!.getBoundingClientRect()
      const { offsetTop, offsetLeft, offsetHeight } = docked
      const foot = page.bottom - (hotbar.current?.getBoundingClientRect().top ?? page.bottom)
      play.setBeside(dock === 'top' ? { left: 0, right: 0, top: offsetTop + offsetHeight, bottom: foot } : { left: column.current?.getBoundingClientRect().left ?? 0, right: page.right - offsetLeft, top: 0, bottom: page.height * STICK_SHARE })
    }
    tell()
    const ro = new ResizeObserver(tell)
    ro.observe(docked)
    ro.observe(box.current!)
    return () => {
      ro.disconnect()
      play.setBeside(null)
    }
  }, [play, dock, docked])

  // The first time, into the world where they are on the earth, if that is on the map; downtown, if they will not tell (once the map has it, and they know).
  const ask = useCallback(async () => {
    const spot = await askSpot()
    if (spot === 'refused' && play!.hasDowntown) {
      play!.hold(Infinity)
      return setIsRefused(true)
    }
    setAsking(false)
    // (What they are told already stays until they choose, but for the place itself.)
    if (typeof spot === 'string') return play!.hold(0)
    setIsRefused(false)
    play!.arrive(spot)
  }, [play])
  useEffect(() => {
    if (!play || !shown.isReady || isChoosing || !(shown.isNew || isAsking())) return
    setAsking(true)
    play.hold(ASK_MOST_MS)
    void ask()
  }, [play, ask, shown.isReady, shown.isNew, isChoosing])

  // In the world, the page is not left by a key pressed by accident.
  useEffect(() => (isLoading || outBy ? undefined : keepPage()), [isLoading, outBy])
  // (Refreshed by itself, it would take them from where they play now.)
  useEffect(() => (outBy ? keepPageWhile(() => true) : undefined), [outBy])

  // The keyboard's own: what is in hand, and the bag, the map and the codex, open or not. (Walking and jumping are the game's: play.ts.)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || isCovered || !isPlayed(e)) return
      const slot = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)
      // (Over the open pack a number picks its place there too: WeatPack.tsx.)
      // (Beside a thing's open menu a number picks of that.)
      if (slot && play?.pickDoing(+slot[1] - 1)) return e.preventDefault()
      if (slot && !RULES.isBuildable) return isBagOpen ? undefined : play?.turnHand(+slot[1] - 1)
      if (slot) return setAt(+slot[1] - 1)
      if (e.code === 'KeyB') setIsBagOpen(!isBagOpen)
      else if (e.code === 'KeyC' && !RULES.isBuildable) setIsPlayerOpen(!isPlayerOpen)
      else if (e.code === 'KeyJ' && !RULES.isBuildable) setIsJournalOpen(!isJournalOpen)
      else if (e.code === 'KeyK' && !RULES.isBuildable) setIsCodexOpen(!isCodexOpen)
      else if (e.code === 'KeyM') setIsMapOpen(!isMapOpen)
      else if (e.code === 'KeyN') setSmallMapZoom(nextZoom(smallMapZoom()))
      else if (e.code === 'KeyT') turnSocial('players')
      else if (e.code === 'KeyO') turnSocial('friends')
      // (F is the window's in use where it has something for it; it shuts the window of the thing at hand, too.)
      else if (e.code === 'KeyF') windows.takes('KeyF') || (isUsing && near?.id === used!.id ? setUsed(null) : play?.useNear())
      // (In the pack, and where it lies beside a store or a shop, not what is in hand.)
      else if (e.code === 'KeyG') isUsing || windows.takes('KeyG') || e.defaultPrevented || play?.discardHand()
      else if (e.code === 'KeyR') play?.reload()
      else if (e.code === 'KeyV' && play) {
        const camera = play.turnCompass()
        // (Pressed again, only the last is told.)
        notify(t(`weat.camera.${camera}`), 1500, 'camera')
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [isBagOpen, isPlayerOpen, isCodexOpen, isJournalOpen, isMapOpen, isUsing, used, near, isCovered, setAt, play, windows])

  // Escape shuts what is open, one thing with each press, and with nothing open brings up the menu. (Heard before the windows hear it, while those it shuts are still there.)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || isCovered || !shown.isReady || !isPlayed(e) || !isEscapeLeft(windows, e)) return
      if (!play?.closeMenu()) setIsMenuOpen(true)
    }
    addEventListener('keydown', onKey, true)
    return () => removeEventListener('keydown', onKey, true)
  }, [isCovered, shown.isReady, play, windows])

  // Enter opens the chat, whatever was pressed last with the mouse; a button come to with Tab it presses, as ever.
  const isTabbed = useRef(false)
  useEffect(() => {
    const onDown = () => void (isTabbed.current = false)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') isTabbed.current = true
      if (e.key !== 'Enter' || e.isComposing || e.repeat || e.ctrlKey || e.metaKey || e.altKey || isCovered || !shown.isReady) return
      const el = e.target as HTMLElement | null
      if (!isPlayed(e) || (isTabbed.current && el?.closest?.('button, a'))) return
      e.preventDefault()
      setIsChatOpen(true)
    }
    addEventListener('pointerdown', onDown, true)
    addEventListener('keydown', onKey)
    return () => {
      removeEventListener('pointerdown', onDown, true)
      removeEventListener('keydown', onKey)
    }
  }, [isCovered, shown.isReady, setIsChatOpen])

  // (The dev panel's readings: under how a driver is led, 96 px at the most, the team's plates, which are 44 px one from the next, and the player's tasks, 52 px. Held sideways they are at the left too, in three rows, clear of the marks beside the small map.)
  const plates = Math.max(0, shown.team.members.length - 1)
  const isLed = !!shown.leads
  const tasks = [shown.own.errand, shown.own.job].filter(Boolean).length
  const isAdmin = useIsAdmin()
  useEffect(() => {
    if (!DEV_PANEL_ENABLED) return
    const { style } = document.documentElement
    const top = 14 + 44 * plates + 52 * tasks + (isLed ? 96 : 0)
    const places = {
      '--dev-fps-column-top': `calc(var(--bar) + ${Math.max(60, top)}px)`,
      ...(sideways && {
        '--dev-fps-line-top': `calc(env(safe-area-inset-top) + ${Math.max(50, top)}px)`,
        '--dev-fps-line-left': 'calc(var(--side) + 8px)',
        '--dev-fps-line-shift': '0px',
        '--dev-fps-line-width': '272px',
      }),
    }
    for (const [name, value] of Object.entries(places)) style.setProperty(name, value)
    return () => Object.keys(places).forEach((name) => style.removeProperty(name))
  }, [plates, tasks, isLed, sideways])
  const dev = useMemo<DevConfig>(() => ({ tunables: [weatTuning], without: ['chips', 'rendering'], at: DEV_AT, sections: DEV_PANEL_ENABLED && play && <WeatDev play={play} onRefused={() => setIsRefused(true)} /> }), [play])

  /** Into the dark; over once it is. */
  const dusk = () => dark.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DUSK_MS, easing: 'ease-in-out', fill: 'forwards' }).finished
  const rise = () => {
    setIsRising(true)
    void dusk()?.then(() => play?.askRise(), () => {})
  }
  /** Out of the world, for the page to be refreshed. */
  const leave = async () => {
    await dusk()?.catch(() => {})
    play?.leave()
  }
  leaving.current = leave

  // The pad.
  const ways = useRef(new Set<Way>())
  const onHold = useCallback<PadHold>(
    (action, isDown) => {
      if (action === 'jump') return isDown ? play?.jump() : undefined
      if (action === 'attack' || action === 'fire') return play?.setAttack(isDown)
      if (action === 'aim') return isDown ? play?.setFar() : undefined
      if (action === 'reload') return isDown ? play?.reload() : undefined
      if (action === 'brake') return play?.setBrake(isDown)
      if (action === 'getOut') return isDown ? play?.getOut() : undefined
      if (action === 'run') return play?.setRun(isDown)
      if (!(action in WAY)) return
      const way = action as Way
      if (isDown) ways.current.add(way)
      else ways.current.delete(way)
      let [x, y] = [0, 0]
      for (const w of ways.current) (x += WAY[w][0]), (y += WAY[w][1])
      play?.setWay(x, y)
    },
    [play],
  )
  // (The stick turns them any way round, evenly; the arrows, eight ways.)
  const onPoint = useCallback<PadPoint>((x, y) => play?.setWay(x, y), [play])
  /** The stick's own. */
  const column = useRef<HTMLDivElement>(null)
  const hotbar = useRef<HTMLDivElement>(null)
  const hasGun = !!gunAt(shown.own.pack, shown.own.hand)
  const pad = usePad(shown.drives ? DRIVING_PAD : hasGun ? GUN_PAD : PAD, onHold, null, onPoint)

  // The world under a finger or the mouse.
  const pointOf = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top] as const
  }
  const isTouch = (e: React.PointerEvent) => e.pointerType === 'touch'
  /** The finger last landed on the world, and on the stick, while it is down. */
  const onWorld = useRef<Landed | null>(null)
  const onStick = useRef<Landed | null>(null)
  const lifted = (e: React.PointerEvent) => {
    for (const on of [onWorld, onStick]) if (on.current?.id === e.pointerId) on.current = null
  }
  const stickHandlers = {
    ref: column,
    onPointerDownCapture: (e: React.PointerEvent) => {
      if (!isPair(e, onWorld.current)) return void (onStick.current = landedOf(e))
      e.stopPropagation()
      box.current!.setPointerCapture(e.pointerId)
      play?.pointerDown(e.pointerId, ...pointOf(e), true)
    },
    onPointerUpCapture: (e: React.PointerEvent) => {
      const from = onStick.current
      lifted(e)
      if (from?.id === e.pointerId && !ways.current.size && e.timeStamp - from.at < TAP_MS && Math.hypot(e.clientX - from.x, e.clientY - from.y) < TAP_PX) play?.tapUnder(...pointOf(e))
    },
    onPointerCancelCapture: lifted,
  }
  // What is over the stick's round and stands at a thing (`data-at-thing`) is pressed, not the stick; dragged on, that finger is the stick's after all.
  useEffect(() => {
    let from: PointerEvent | null = null
    const onDown = (e: PointerEvent) => {
      const r = e.pointerType === 'touch' && (e.target as Element).closest('[data-at-thing]') && column.current?.firstElementChild?.getBoundingClientRect()
      if (r && Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width / 2) from = e
    }
    const onMove = (e: PointerEvent) => {
      if (from?.pointerId !== e.pointerId || Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) < TAP_PX) return
      const { pointerId, pointerType, clientX, clientY } = from
      from = null
      column.current?.firstElementChild?.dispatchEvent(new PointerEvent('pointerdown', { pointerId, pointerType, clientX, clientY, bubbles: true, cancelable: true }))
    }
    const onUp = (e: PointerEvent) => void (from?.pointerId === e.pointerId && (from = null))
    const on = { pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointercancel: onUp }
    for (const [name, hear] of Object.entries(on)) addEventListener(name, hear as EventListener, true)
    return () => Object.entries(on).forEach(([name, hear]) => removeEventListener(name, hear as EventListener, true))
  }, [])
  // (Listened to by hand: only so can it keep the browser from zooming the page.)
  useEffect(() => {
    const el = box.current!
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const px = e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE_PX : 1) * (e.ctrlKey ? PINCH_TIMES : 1)
      play?.zoomBy(Math.exp(-Math.max(-WHEEL_PX_MAX, Math.min(WHEEL_PX_MAX, px)) * ZOOM_EACH_PX))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [play])

  // Each thing's picture, taken once by the stage.
  const pictures = useMemo(() => new Map<string, string>(), [play])
  const pictureOf = (item: Item) => {
    const key = keyOf(item)
    if (!pictures.has(key) && play) pictures.set(key, play.stage.picture(item))
    return pictures.get(key)
  }

  const refreshWhen: RefreshWhen = {
    isBusy: () => !play || isLoading || !!outBy || isOpening || play.isBusy,
    isEndless: true,
    leave,
    // (Held upright, in the middle of what the small map leaves.)
    row: 'max-sm:pr-[calc(max(4vw,20px,env(safe-area-inset-right))+104px)] landscape-phone:pr-0',
    button: GROUND,
  }
  const { ask: askRefresh, dialog: refreshDialog } = useRefreshPage(refreshWhen)
  const update = useSyncExternalStore(onNewer, isPostponed, () => false) ? askRefresh : null

  const gearPictureOf: PictureOf = (kind) => play?.stage.gearPicture(kind)

  // What was just taken in hand, named for a moment.
  const name = useRef<HTMLSpanElement>(null)
  const wasAt = useRef(at)
  useEffect(() => {
    if (wasAt.current === at) return
    wasAt.current = at
    name.current?.animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: NAME_MS, easing: 'ease-out' })
  }, [at])

  const inHand = shown.own.pack[at]
  const [beforeWord, handWord, afterWord] = RULES.isBuildable ? ['', '', itemName(hand)] : inHand ? namePartsOf(inHand) : ['', '', t('weat.player.emptyHanded')]
  // (At once: a phone shows its keyboard only for a field that takes the focus within the press.)
  const chatButton = shown.isReady && !isLoading && <ChatButton className={chat.isOpen ? 'invisible' : ''} onOpen={() => flushSync(() => setIsChatOpen(true))} />
  const menu = shown.isReady && !RULES.isBuildable && <Menu own={shown.own} askedBy={shown.friends.asking.length} isKeyed={!pad.isShown} onOpen={(entry) => (entry === 'social' ? turnSocial('friends') : (entry === 'settings' && pad.isShown ? setIsMenuOpen : OPENS[entry])((was) => !was))} />
  const isNamedByPad = isTight && !!pad.bottomRight
  /** Over what is at the lower right, however the screen is held. */
  const scale = play && <Scale zoomed={zoomed} pxPerMetre={() => play.stage.pxPerMetre} className={isNamedByPad ? '' : '!absolute right-0 bottom-full mb-2'} />
  /** And over that, where they are now, as they come there; in its place on the lowest of screens, where there is no room for both. */
  const whereabouts = play && !RULES.isBuildable && <WeatWhereabouts play={play} isSeen={isLoadingGone && !isAway} className={isNamedByPad ? '' : '!absolute right-0 bottom-full mb-10 landscape-phone:mb-14 [@media(max-height:360px)]:!mb-2'} />
  /** What is in hand, told for a moment: over the nine, or, where the pad lies on them (`isNamedByPad`), over its buttons, in more lines sooner than over the stick. */
  const named = (className: string) => (
    <span ref={name} data-in-hand="" className={cn(LABEL, 'pointer-events-none opacity-0', className)}>
      {beforeWord}
      {handWord && <span className={QUALITY_TEXT[inHand?.q ?? 0]}>{handWord}</span>}
      {afterWord}
    </span>
  )
  const propsOf = (fixture: Fixture): PanelProps => ({ fixture, own: shown.own, play: play!, shows: shown.shows[fixture.id], timed: shown.timed, ask: (what) => play!.askThing(fixture.id, what), onClose: () => setUsed(null), pictureOf: gearPictureOf })
  const coins = () =>
    !RULES.isBuildable && (
      <Tip side="top" content={<Details name={t('weat.fact.coins')} value={shown.own.coins} />}>
        <div className={cn('flex items-center before:absolute before:inset-x-0 before:-inset-y-1.5', LABEL, 'relative')}>
          <Coins n={shown.own.coins} />
        </div>
      </Tip>
    )
  const lost = healthLost(shown.own).value
  const healthFull = healthMost(shown.own).value + lost
  const healthDetails = <Details name={t('weat.fact.health')} value={<HealthText of={shown.own} />} facts={healthFacts(shown.own)} />
  /** Health and stamina: each on its own plate, or, `isBare`, both on one. */
  const vitals = (isBare = false) => (
    <>
      <Meter label={t('weat.fact.health')} icon={STATUS_ICONS.health} iconRef={heart} share={shown.own.health / healthFull} details={healthDetails} isBare={isBare}>
        <div className={cn(FILL, 'bg-health-lost transition-[width] delay-300 duration-500 ease-out')} />
        <div className={cn(FILL, 'bg-danger transition-[width] duration-150 ease-out')} />
        <div className={WORN} style={{ '--worn': `${(lost / healthFull) * 100}%` } as CSSProperties} />
      </Meter>
      <Meter label={t('weat.fact.stamina')} icon={STATUS_ICONS.stamina} barRef={stamina} details={<StaminaDetails now={staminaNow} />} isBare={isBare}>
        <div className={cn(FILL, 'bg-stamina group-data-tired:bg-stamina/45')} />
        <div className={WORN} />
      </Meter>
    </>
  )
  const carMeters = (className?: string) =>
    shown.drives && (
      <div className={cn('flex gap-1.5', className)}>
        {shown.drives.bike ? <BikeMeter bike={shown.drives.bike} health={shown.drives.health} /> : <CarMeter {...shown.drives} />}
        <TankMeter {...shown.drives} />
      </div>
    )
  /** The nine at hand, and, but for a phone held sideways (`isBlock`: beside the small map, three by three, without them), the meters over them. */
  const bar = (className: string, isBlock = false) =>
    shown.isReady && (
      <div ref={hotbar} className={cn('relative flex flex-col gap-1.5', isBlock && 'w-36')}>
        {!isBlock && <EffectIcons own={shown.own} update={update} className="-my-1.5 -ml-1" />}
        {isBlock ? named('absolute top-full right-0 mt-2') : !isNamedByPad && named('absolute bottom-full left-1/2 mb-2 -translate-x-1/2')}
        {!isBlock && (
          <>
            <div className="flex gap-1.5">
              {!RULES.isBuildable && (
                <Tip side="top" content={<ExperienceDetails xp={shown.own.xp} />}>
                  <div className={cn(LABEL, 'relative flex min-w-6.5 items-center justify-center px-1.5 before:absolute before:inset-x-0 before:-inset-y-1.5')}>
                    <Level xp={shown.own.xp} />
                  </div>
                </Tip>
              )}
              {vitals()}
              {coins()}
            </div>
            {!RULES.isBuildable && <Experience xp={shown.own.xp} />}
            {carMeters()}
          </>
        )}
        {RULES.isBuildable ? (
          <Hotbar {...{ slots, at, own: shown.own, pictureOf, className }} isNumbered={!pad.isShown} onTake={setAt} />
        ) : (
          <PackBar play={play} own={shown.own} using={shown.using} isNumbered={!pad.isShown} pictureOf={gearPictureOf} onTake={(i) => (i === at ? play?.pressHand() : setAt(i))} className={className} tipSide={isBlock ? 'left' : 'top'} />
        )}
      </div>
    )

  const quit = () => go('/')
  return (
    <GameBase
      dev={dev}
      inGame={{ quit, away: false }}
      refresh={refreshWhen}
      report={{ kinds: ['connection', 'progress'], about: () => play?.about() ?? {} }}
      topLeft={{ upright: null, sideways: <div inert={isAway} className={cn(HIDING, 'mt-2')}>{chatButton}</div> }}
      bottomLeft={{ upright: pad.bottomLeft ? <div className={STICK} {...stickHandlers}>{pad.bottomLeft.upright}</div> : !isTight && chatButton, sideways: null }}
      bottom={{
        upright: (
          // (The menu ends the screen's last row: beside the nine, or, with no room for that, under them, clear of the pad.)
          <div className="!pointer-events-none flex flex-col gap-2 *:pointer-events-auto">
            {bar(isTight ? 'w-[calc(100vw-1.5rem)]' : 'w-108')}
            {isTight && (
              <div className="!pointer-events-none flex justify-between *:pointer-events-auto">
                {chatButton || <span />}
                {menu}
              </div>
            )}
          </div>
        ),
        sideways: null,
      }}
      bottomRight={{
        upright: (
          <div className="relative flex flex-col items-end gap-3">
            <div className={isNamedByPad ? 'pointer-events-none absolute right-0 bottom-full mb-2 flex w-max flex-col items-end gap-2' : 'contents'}>
              {whereabouts}
              {scale}
              {isNamedByPad && named('max-w-[calc(100vw-172px)] text-right text-balance whitespace-normal')}
            </div>
            {/* (A gun's four beside the stick: closer on a narrow phone, and with no room for them all the last over the first.) */}
            {pad.bottomRight && <div className="[&>div]:flex-wrap-reverse max-[400px]:[&>div]:gap-2">{pad.bottomRight.upright}</div>}
            {!isTight && (
              <div className="flex gap-2">
                {pad.isShown && chatButton}
                {menu}
              </div>
            )}
          </div>
        ),
        sideways: (
          <div className="!pointer-events-none relative flex items-end gap-8 *:pointer-events-auto max-[720px]:gap-4">
            {scale}
            {whereabouts}
            {menu}
            {/* (Two side by side, as wide as what is over them, a third over the first; the menu well clear of them.) */}
            {pad.bottomRight ? (
              <div className="w-26 [&>div]:flex-row-reverse [&>div]:flex-wrap-reverse [&>div]:gap-2">{pad.bottomRight.sideways}</div>
            ) : (
              <div className="flex gap-2">
                {!RULES.isBuildable && (
                  <GlassButton size="lg" aria-label={t(hasGun ? 'shared.pad.act.fire' : 'weat.hud.attack')} className={ROUND} onPointerDown={() => play?.setAttack(true)} onPointerUp={() => play?.setAttack(false)} onPointerLeave={() => play?.setAttack(false)}>
                    <Icon icon={hasGun ? BulletIcon : PunchIcon} />
                  </GlassButton>
                )}
                <GlassButton size="lg" aria-label={t('weat.hud.jump')} className={ROUND} onClick={() => play?.jump()}>
                  <Icon icon={ArrowUpDoubleIcon} />
                </GlassButton>
              </div>
            )}
          </div>
        ),
      }}
      footAlign={isTight ? 'under' : 'end'}
      isFootHidden={isAway}
      isStatusHidden={isOpening}
      settings={play ? weatSettings({ picture: shown.picture, pad: pad.setting }) : []}
      // (There on a test server only: WeatAdmin.tsx.)
      deeds={[
        { key: 'opening', name: t('weat.opening.watch'), icon: ClapperboardIcon, onSelect: () => play?.playOpening() || notify(t('weat.opening.busy')) },
        ...(DEV_PANEL_ENABLED && isAdmin ? [{ key: 'admin', name: t('weat.settings.admin'), icon: DashboardSquare01Icon, onSelect: () => go('/weat/admin/') }] : []),
      ]}
      settingsNote={WEAT_VERSION && <span className="text-sm text-muted-foreground tabular-nums">{WEAT_VERSION}</span>}
      settingsOpen={{ is: isSettingsOpen, onChange: setIsSettingsOpen }}
    >
      <div
        ref={box}
        data-world=""
        className="fixed inset-0 touch-none overflow-hidden bg-world select-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          // (The others move the camera as they are dragged: play.ts.)
          if (e.button) return play?.dragFrom(...pointOf(e), e.button === 2)
          ;(document.activeElement as HTMLElement | null)?.blur?.()
          const stick = onStick.current
          if (stick && isPair(e, stick)) {
            // (The stick is told to let go: taken so soon, it may not have had hold of the finger yet, and would not hear that it lost it.)
            stick.on.dispatchEvent(new PointerEvent('pointercancel', { pointerId: stick.id, pointerType: 'touch', bubbles: true }))
            e.currentTarget.setPointerCapture(stick.id)
            const r = e.currentTarget.getBoundingClientRect()
            play?.pointerDown(stick.id, stick.x - r.left, stick.y - r.top, true)
          }
          if (isTouch(e)) onWorld.current = landedOf(e)
          play?.pointerDown(e.pointerId, ...pointOf(e), isTouch(e))
        }}
        onPointerMove={(e) => play?.pointerMove(e.pointerId, ...pointOf(e), isTouch(e), e.buttons)}
        onPointerUp={(e) => (lifted(e), play?.pointerUp(e.pointerId))}
        onPointerCancel={(e) => (lifted(e), play?.pointerUp(e.pointerId, true))}
        onPointerLeave={() => play?.pointerOut()}
        onContextMenu={(e) => e.preventDefault()}
        // (Nor does the middle button scroll the page.)
        onMouseDown={(e) => e.button === 1 && e.preventDefault()}
      >
        <canvas ref={canvas} className="absolute top-0 left-0 max-w-none [image-rendering:pixelated]" />
        {/* Struck: red comes in from the edges; near the end of one's health it stays. */}
        <div className={cn('pointer-events-none absolute inset-0 transition-opacity duration-500', EDGES, shown.isReady && !isAway && shown.own.health < healthFull * LOW_HEALTH ? 'opacity-45' : 'opacity-0')} />
        <div ref={red} className={cn('pointer-events-none absolute inset-0 opacity-0', EDGES)} />
        <div ref={words} data-moving="" data-keyed={pad.isShown ? undefined : ''} inert={isAway} className={cn('group/words pointer-events-none absolute inset-0 overflow-hidden inert:delay-300', HIDING)} />
        {/* Asleep: slowly darker, never all black. */}
        <div className={cn('pointer-events-none absolute inset-0 bg-shade transition-opacity ease-in-out', shown.isAsleep ? 'opacity-80 duration-[4000ms]' : 'opacity-0 duration-700')} />
        {/* (Under the lift, whose foot is no lower than this on any screen.) */}
        {ride && (
          <div className={cn('dark pointer-events-none absolute inset-x-4 top-[86%] transition-opacity duration-300', ride === 'out' && 'opacity-0')}>
            <WeatTip isOne />
          </div>
        )}
        <div ref={dark} className="pointer-events-none absolute inset-0 bg-shade opacity-0" />
      </div>
      {play && shown.isReady && <Guide play={play} isHidden={isAway} />}
      {/* What of the page is clear, for a room to lie in: beside the small map (held sideways, the nine beside it), or, upright, under it. */}
      <div
        ref={clear}
        className="pointer-events-none invisible fixed top-[calc(var(--bar)+8px)] right-[calc(max(4vw,20px,env(safe-area-inset-right))+232px)] bottom-[calc(var(--foot,0px)+8px)] left-[max(12px,env(safe-area-inset-left))] portrait:top-[calc(var(--bar)+156px)] portrait:right-3 portrait:max-sm:top-[calc(var(--bar)+128px)] portrait:max-sm:right-2 portrait:max-sm:left-2 landscape-phone:top-[max(8px,env(safe-area-inset-top))] landscape-phone:right-[calc(max(12px,env(safe-area-inset-right))+312px)] landscape-phone:bottom-2 landscape-phone:left-[calc(var(--side)+8px)]"
      />
      {/* At the thing in the room they use, or press on. */}
      {play && shown.menu && !isAway && <ThingMenu key={shown.menu.id} play={play} thing={shown.menu} isKeyed={!pad.isShown} />}
      {/* (Used by holding, it is broken off by letting go.) */}
      {play && isGoing(shown.using) && settings.useBy !== 'hold' && !isAway && <StopUsing play={play} isTouch={pad.isShown} />}
      {/* (Its panel open, a thing has it there.) */}
      {play && shown.timed && used?.id !== shown.timed.thing && (
        <AtThing play={play} thing={shown.timed.thing}>
          <TimeRing time={shown.timed} label={t(TIMED[shown.timed.does].name)} className="absolute -translate-1/2">
            <Icon icon={TIMED[shown.timed.does].icon} />
          </TimeRing>
        </AtThing>
      )}
      {play && near && beside?.is === 'beside' && !shown.menu && (
        <AtThing key={near.id} play={play} thing={near.id}>
          <beside.View {...propsOf(near)} />
        </AtThing>
      )}
      {play && shown.paper && !isAway && (
        <AtThing play={play} thing={PAPER_PIN}>
          <PaperCard paper={shown.paper} />
        </AtThing>
      )}
      {pad.sidewaysStick && sideways && (
        <div inert={isAway} className={cn(HIDING, 'fixed bottom-0 left-[var(--side)] pb-[max(12px,env(safe-area-inset-bottom))] pl-3', STICK)} {...stickHandlers}>
          {pad.sidewaysStick}
        </div>
      )}

      {/* The player's own, held sideways: at the foot, between the stick and the menu; one tip for all of a panel no higher than the menu. */}
      {sideways && shown.isReady && (
        <div inert={isAway} className={cn(HIDING, 'pointer-events-none fixed z-10 mx-auto flex max-w-80 flex-col gap-1.5 *:pointer-events-auto', BETWEEN)}>
          {carMeters('flex-wrap *:min-w-24')}
          <div className="flex self-start">{coins()}</div>
          <Tip
            side="top"
            content={
              <div className="flex flex-col gap-2">
                {healthDetails}
                <StaminaDetails now={staminaNow} />
                {!RULES.isBuildable && <ExperienceDetails xp={shown.own.xp} />}
              </div>
            }
          >
            <div className={cn('flex h-12 flex-col justify-center gap-1 px-2.5', GROUND)}>
              <div className="flex items-center gap-2">
                {!RULES.isBuildable && <Level xp={shown.own.xp} className={FIGURE} />}
                <div className="flex min-w-0 flex-1 flex-col">{vitals(true)}</div>
              </div>
              {!RULES.isBuildable && <Experience xp={shown.own.xp} isBare />}
            </div>
          </Tip>
        </div>
      )}

      {!isLoadingGone && <Loading of={() => canvas.current!} fill={loaded} trouble={trouble} isAgain={isAgain} isAside={isOpening} isOver={!isLoading} onGone={() => setIsLoadingGone(true)} />}

      {play && <Surgery of={outBy ? null : surgery} now={() => play.earthNow} onQuit={quit} />}

      {/* In the corner at the top left, level with the bar, which has nothing there (nav.ts, isBackInMenu). */}
      {play && (
        <div className="pointer-events-none fixed top-[calc(var(--bar)-48px)] left-[max(4vw,20px,env(safe-area-inset-left))] z-10 flex h-12 items-center gap-1.5 landscape-phone:gap-1 landscape-phone:top-[max(8px,env(safe-area-inset-top))] landscape-phone:left-[max(12px,env(safe-area-inset-left))] landscape-phone:h-auto landscape-phone:flex-col landscape-phone:items-start">
          {shown.isReady && !isLoading && (
            <div inert={isAway} className={cn('pointer-events-auto flex', HIDING)}>
              <Online count={shown.count} isOpen={social === 'players' && !isAway} onPress={() => turnSocial('players')} />
            </div>
          )}
          <Readings play={play} className="landscape-phone:flex-col" />
        </div>
      )}
      {/* How a driver is led: at the top, in the middle; on a phone held upright, in the corner, over the team; held sideways, beside the nine (below). */}
      {play && shown.leads && !isNarrow && !sideways && (
        <div inert={isAway} className={cn('pointer-events-none fixed top-[calc(var(--bar)+12px)] left-1/2 z-10 -translate-x-1/2', HIDING)}>
          <Navigator play={play} leads={shown.leads} />
        </div>
      )}
      {/* The team under it; held sideways, beside the column, over the stick. */}
      {play && shown.isReady && !isLoading && (
        <div inert={isAway} className={cn('pointer-events-none fixed top-[calc(var(--bar)+8px)] left-[max(4vw,20px,env(safe-area-inset-left))] z-10 landscape-phone:top-[max(8px,env(safe-area-inset-top))] landscape-phone:left-[calc(var(--side)+8px)]', HIDING)}>
          {isNarrow && <Navigator play={play} leads={shown.leads} className="mb-2 max-w-[calc(100vw-2*max(4vw,20px)-132px-44px)]" />}
          <TeamPlates team={shown.team} mates={shown.mates} id={play.myId} onOpen={(id) => (setMateAt(id), setIsMateOpen(true))} />
          {(shown.own.errand || shown.own.job) && <TasksNow own={shown.own} now={play.earthNow} className={cn('mt-1.5 max-w-[min(18rem,calc(100vw-2*max(4vw,20px)-132px-44px))]', sideways && isLed && 'max-w-32')} />}
        </div>
      )}
      {/* In the corner at the top right, level with what is at the left. */}
      {play && shown.isReady && (
        <Minimap
          play={play}
          isHidden={isAway}
          className="fixed top-[calc(var(--bar)-48px)] right-[calc(max(4vw,20px,env(safe-area-inset-right))+28px)] z-10 w-40 max-sm:w-31 landscape-phone:top-[max(8px,env(safe-area-inset-top))] landscape-phone:right-[calc(max(12px,env(safe-area-inset-right))+28px)] landscape-phone:w-28"
          onOpen={() => setIsMapOpen(!isMapOpen)}
          isKeyed={!isTouched}
          onCompass={() => play.turnCompass()}
        >
          {shown.weather && <WeatherNow weather={shown.weather} />}
        </Minimap>
      )}
      {/* Under it, who was killed by whom: there for one who has fallen too, but not while they see again how. */}
      {play && shown.isReady && !isLoading && !ride && !outBy && !isOpening && !surgery && !isReplaying && (
        <Kills play={play} lines={kills} className={cn('fixed z-10', UNDER_MAP)} />
      )}
      {sideways && (
        <div inert={isAway} className={cn(HIDING, 'fixed top-[max(8px,env(safe-area-inset-top))] z-10', BESIDE_MAP)}>
          {bar('w-36 grid-cols-3', true)}
        </div>
      )}
      {/* What the player is under, held sideways: beside the nine, below how a driver is led, which keeps clear of the team and the tasks (128 px); else over the meters. */}
      {play && sideways && shown.isReady && (
        <div inert={isAway} className={cn(HIDING, 'pointer-events-none fixed top-[max(8px,env(safe-area-inset-top))] right-[calc(max(12px,env(safe-area-inset-right))+312px)] z-10 flex flex-col items-end gap-2', plates || tasks ? 'left-[calc(var(--side)+144px)]' : 'left-[calc(var(--side)+8px)]')}>
          <Navigator play={play} leads={shown.leads} className="max-w-full" />
          <EffectIcons own={shown.own} update={update} tipSide="bottom" className="pointer-events-auto -mt-1.5 flex-row-reverse flex-nowrap" />
        </div>
      )}
      {/* In the corner at the lower left: beside the hotbar where there is room, else over it, and over the stick. Written with the screen's own keyboard, at the top, clear of it. */}
      {play && shown.isReady && (
        <Chat
          {...{ play, lines: chat.lines, isOpen: chat.isOpen, team: shown.team, isUp: shown.isUp }}
          onClose={() => setIsChatOpen(false)}
          isHidden={isAway}
          className={cn(
            'left-[max(12px,env(safe-area-inset-left))] landscape-phone:left-[calc(var(--side)+8px)]',
            chat.isOpen && isTouched
              ? 'top-[calc(var(--bar)+8px)] w-[min(480px,calc(100vw-24px))] landscape-phone:top-[max(8px,env(safe-area-inset-top))] landscape-phone:w-[min(520px,calc(100vw-var(--side)-var(--end)-16px))]'
              : cn('bottom-[calc(var(--foot)+8px)] w-[min(320px,calc(100vw-24px))]', sideways && (pad.isShown ? 'bottom-[164px] w-80' : 'bottom-24 w-80'), !pad.isShown && !sideways && (chat.isOpen ? 'min-[1320px]:bottom-5' : 'min-[1320px]:bottom-[76px]')),
          )}
        />
      )}
      <GlassDialog data-window="map" open={isMapOpen} onOpenChange={setIsMapOpen}>
        {play && <WholeMap play={play} />}
      </GlassDialog>

      <GlassDialog data-window="pack" open={isBagOpen && !RULES.isBuildable} onOpenChange={setIsBagOpen}>
        {play && <PackDialog {...{ play, own: shown.own, using: shown.using, isNumbered: !pad.isShown, pictureOf: gearPictureOf }} onPlayer={() => setIsPlayerOpen(true)} />}
      </GlassDialog>
      <GlassDialog data-window="player" open={isPlayerOpen} onOpenChange={setIsPlayerOpen}>
        {play && <PlayerDialog {...{ play, own: shown.own, stamina: staminaNow, pictureOf: gearPictureOf }} onPack={() => setIsBagOpen(true)} />}
      </GlassDialog>
      {play && <SocialDialog tab={isAway ? null : social} onTab={setSocial} id={play.myId} {...{ play, team: shown.team, friends: shown.friends, people: shown.people }} />}
      {play && mate && <MateDialog open={isMateOpen} onOpenChange={setIsMateOpen} mate={mate} name={shown.team.members.find((m) => m.id === mateAt)?.name ?? ''} {...{ play, pictureOf: gearPictureOf }} />}
      {play && <CodexDialog open={isCodexOpen} onOpenChange={setIsCodexOpen} {...{ play, codex: shown.codex, pictureOf: gearPictureOf }} />}
      {play && <JournalDialog open={isJournalOpen} onOpenChange={setIsJournalOpen} play={play} own={shown.own} />}
      <SystemMenu open={isMenuOpen} onOpenChange={setIsMenuOpen} onSettings={() => setIsSettingsOpen(true)} onLessons={() => setIsLessonsOpen(true)} onUnstick={() => play?.unstick()} onEndLife={() => setIsEnding(true)} onQuit={quit} />
      <EndLifeDialog open={isEnding} onOpenChange={setIsEnding} onEndLife={() => play?.endLife()} />
      {play && <LessonsDialog open={isLessonsOpen} onOpenChange={setIsLessonsOpen} play={play} isTouch={pad.isShown} pictureOf={gearPictureOf} />}
      <GlassDialog open={isBagOpen && RULES.isBuildable} onOpenChange={setIsBagOpen}>
        <GlassDialogContent className="max-h-[78dvh] w-[min(94vw,560px)] sm:max-w-none landscape-phone:max-h-[calc(100dvh-1rem)]">
          <DialogHead title={t('weat.pack.title')} />
          <Hotbar {...{ slots, at, own: shown.own, pictureOf, isNumbered: !pad.isShown }} onTake={setAt} className="w-full shrink-0" />
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('weat.build.shapes')}>
            {SHAPE_KEYS.map((s) => (
              <GlassButton key={s} size="lg" aria-pressed={shape === s} className={cn('gap-1.5 !pr-3.5 !pl-1.5', shape === s && CHOSEN)} onClick={() => cut(s)}>
                <Picture src={pictureOf({ what: 'block', kind: hand.what === 'block' && isMaterial(hand.kind) ? hand.kind : 'wood', shape: s })} />
                {SHAPES[s].name}
              </GlassButton>
            ))}
          </div>
          <Things title={t('weat.build.materials')}>
            {MATERIAL_KEYS.map((k) => thing({ what: 'block', kind: k, shape }, nameOf(k), `${shown.own.bag[k] ?? 0}`))}
          </Things>
          <Things title={t('weat.build.parts')}>
            {PART_KEYS.map((k) => thing({ what: 'block', kind: k, shape: 'block' }, nameOf(k), bagText(costOf(k))))}
          </Things>
          <Things title={t('weat.build.tools')}>
            {thing({ what: 'pickaxe' }, t('weat.build.pickaxe'))}
            {thing({ what: 'bomb' }, t('weat.build.bomb'), `${shown.own.bombs}`)}
          </Things>
        </GlassDialogContent>
      </GlassDialog>

      <GlassDialog data-window="thing" open={isUsing} onOpenChange={(on) => !on && setUsed(null)}>
        {isUsing && play && (
          <WindowAside value={server && <WeatBust key={server.id} {...{ play, server, hears: heard }} thing={used!} />}>
            <usedPanel.View key={used!.id} {...propsOf(used!)} />
          </WindowAside>
        )}
      </GlassDialog>
      <ClaimDialog
        place={shown.claims}
        onClaim={() => {
          play?.claim()
          setShown((was) => ({ ...was, claims: null }))
        }}
        onClose={() => setShown((was) => ({ ...was, claims: null }))}
      />

      {play && (
        <LookDialog
          open={isChoosing && !(isOpeningDue && !shown.own.gender) && !isOpening && !outBy}
          play={play}
          gender={shown.own.gender}
          onChoose={(gender, look) => {
            // (Held at once: with the word of it back from the server they would be in the world.)
            if (shown.isNew || isAsking()) play.hold(ASK_MOST_MS)
            play.chooseLook(gender, look)
          }}
        />
      )}
      <RefreshDialog {...refreshDialog} />
      <RefusedDialog
        open={isRefused && !outBy}
        onAllowed={ask}
        onEnter={() => {
          setAsking(false)
          setIsRefused(false)
          play?.arriveDowntown()
        }}
      />

      {play && isOpening && !outBy && <Opening play={play} />}
      {fallen && !outBy && <Fell fallen={fallen} isRising={isRising} isReplaying={isReplaying} onReplay={() => play?.replay()} onRise={rise} />}
      {outBy && <WeatPutOut why={outBy} isLoading={isLoading} onEnter={() => (newerNow() ? void refresh({ leave: () => play!.leave() }) : play!.takeOver())} />}

      <GlassDialog open={!!code} onOpenChange={(on) => !on && setCode(null)}>
        {code && play && <CodeStone key={code.id} code={code} play={play} onClose={() => setCode(null)} />}
      </GlassDialog>
    </GameBase>
  )

  /** A thing in the bag: picked, it goes in the slot in hand. */
  function thing(item: Item, name: string, note?: string) {
    const key = keyOf(item)
    return <Thing key={key} name={name} note={note} isOn={keyOf(hand) === key} isLacked={leftOf(item, shown.own) === 0} onPick={() => setSlots(placeItem(slots, at, item))} picture={<Picture src={pictureOf(item)} />} />
  }
  /** The material in hand cut to a shape, and the bag's shown in it. */
  function cut(s: Shape) {
    setLastShape(s)
    if (hand.what === 'block' && isMaterial(hand.kind)) setSlots(placeItem(slots, at, { ...hand, shape: s }))
  }
}

/** A meter's bar, as wide as the meter's `--left`. */
const FILL = `absolute inset-y-0 left-0 w-(--left) ${FULL}`
/** The end of the bar that is not to be had, of stamina until one has rested, of health until one is treated: barred in grey whatever the bar's colour (the user's choice, 2026-12-24), a line where it begins; it draws back as one is. */
const WORN =
  'absolute inset-y-0 right-0 pixel-barred w-(--worn,0%) shadow-[-2px_0_0_var(--popover)] transition-[width] duration-1000 ease-out'

/** How much is left of something (`share`, 0 to 1), as a bar: `children`, its fill; `icon`: the picture that tells which it is (weat/statusIcons.ts), with `iconLabel` where it tells more than that. One that changes with every picture is written to by `barRef`. `details`: its tip. `isBare`: on a panel that has the ground and the tip for it. */
function Meter({ label, icon, iconLabel = '', iconRef, barRef, barClassName, share = 1, details, isBare, children }: { label: string; icon?: string; iconLabel?: string; iconRef?: Ref<HTMLImageElement>; barRef?: Ref<HTMLDivElement>; barClassName?: string; share?: number; details: ReactNode; isBare?: boolean; children: ReactNode }) {
  const percent = Math.max(0, Math.min(1, share)) * 100
  const meter = (
    // (Taller to a finger than it looks.)
    <div className={cn('relative flex items-center gap-1.5', !isBare && ['flex-1 px-2.5 py-1.5 before:absolute before:inset-x-0 before:-inset-y-1.5', GROUND])}>
      {/* (A px of the picture to a px of the screen; the plate no higher for it than the number beside it.) */}
      {icon && <img ref={iconRef} src={icon} alt={iconLabel} draggable={false} className={cn('pointer-events-none size-4 [image-rendering:pixelated]', !isBare && '-my-px')} />}
      <div ref={barRef} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} className={cn(BAR, 'group relative h-2 flex-1', barClassName)} style={{ '--left': `${percent}%` } as CSSProperties}>
        {children}
      </div>
    </div>
  )
  return isBare ? meter : <Tip side="top" content={details}>{meter}</Tip>
}

const PANE_TEXT: Record<PaneState, string> = { whole: '', cracked: 'text-warning', broken: 'text-danger' }
/** What is left in its tank, or in its battery; one that goes by legs alone has neither. */
function TankMeter({ bike, fuel }: { bike?: BikeKind; fuel: number }) {
  const by = bike ? BIKES[bike].goesBy : 'fuel'
  if (by === 'legs') return null
  const name = t(`weat.hud.meters.${by}`)
  return (
    <Meter label={name} icon={STATUS_ICONS[by]} share={fuel} details={<Details name={name} facts={[[t('weat.hud.meters.now'), percentOf(fuel)]]} />}>
      <div className={cn(FILL, by === 'battery' ? 'bg-battery' : 'bg-fuel', 'transition-[width] duration-500 ease-out')} />
    </Meter>
  )
}

/** How what one rides is: its health, told by it seen from its side. */
const BikeMeter = ({ bike, health }: { bike: BikeKind; health: number }) => (
  <Meter label={t('weat.hud.meters.car')} icon={BIKE_ICONS[bike]} iconLabel={t(`weat.bike.${bike}`)} share={health} details={<Details name={t(`weat.bike.${bike}`)} facts={[[t('weat.hud.meters.car'), percentOf(health)]]} />}>
    <div className={cn(FILL, 'bg-vehicle transition-[width] duration-150 ease-out')} />
  </Meter>
)

/** How the car one drives is: its health, told by the car seen from its side, its windows in the colour of the worst of the four: through a broken one, who is in it is struck. The tip tells of each. */
function CarMeter({ health, panes }: { health: number; panes: readonly PaneState[] }) {
  const looks = panes.join()
  const icon = useMemo(() => carIcon(looks.split(',') as PaneState[]), [looks])
  const windows = panes.map((state, i) => [t(`weat.hud.windows.sides.${PANES[i]}`), t(`weat.hud.windows.states.${state}`), PANE_TEXT[state]] as const)
  return (
    <Meter
      label={t('weat.hud.meters.car')}
      icon={icon}
      iconLabel={`${t('weat.hud.windows.name')}: ${windows.map(([side, state]) => `${side} ${state}`).join(', ')}`}
      share={health}
      details={
        <div className="space-y-2">
          <Details name={t('weat.hud.meters.car')} facts={[[t('weat.hud.meters.now'), percentOf(health)]]} />
          <Details name={t('weat.hud.windows.name')} facts={windows} />
        </div>
      }
    >
      <div className={cn(FILL, 'bg-vehicle transition-[width] duration-150 ease-out')} />
    </Meter>
  )
}

/** The player's level: the number alone, before their health (the user's choice, 2026-12-23: as in Dota, with no word). */
const Level = ({ xp, className }: { xp: number; className?: string }) => {
  const { level } = levelOf(xp)
  return (
    <span role="img" aria-label={`${t('weat.fact.level')} ${level}`} className={className}>
      {level}
    </span>
  )
}

const QUARTERS = [1, 2, 3, 4]
/** How far the player is to the next level: at the last there is none, and it is full. */
function Experience({ xp, isBare }: { xp: number; isBare?: boolean }) {
  const { level, into, need } = levelOf(xp)
  return (
    <Meter label={t('weat.player.xp')} share={need ? into / need : 1} details={<ExperienceDetails xp={xp} />} isBare={isBare} barClassName={isBare ? 'h-1.5' : undefined}>
      {/* (A new level begins empty.) */}
      <div key={level} className={cn(FILL, 'bg-experience transition-[width] duration-500 ease-out starting:w-0')} />
      {/* In quarters, to be read at a glance (the user's choice, 2026-12-23). */}
      <div aria-hidden className="absolute inset-0 grid grid-cols-4 divide-x-2 divide-popover">
        {QUARTERS.map((q) => (
          <span key={q} />
        ))}
      </div>
    </Meter>
  )
}
function ExperienceDetails({ xp }: { xp: number }) {
  return <Details name={t('weat.player.xp')} value={xpText(xp)} />
}

const percentOf = (share: number) => `${Math.ceil(share * 100)}%`

/** How often the numbers of an open tip are read (ms). */
const TIP_EVERY_MS = 200
/** Stamina in numbers: what there is of what there can be, and what only a bed gives back. */
function StaminaDetails({ now }: { now: RefObject<Stamina> }) {
  const [{ left, most, full }, setShown] = useState(now.current)
  useEffect(() => {
    const timer = setInterval(() => setShown({ ...now.current }), TIP_EVERY_MS)
    return () => clearInterval(timer)
  }, [now])
  return <Details name={t('weat.fact.stamina')} value={<StaminaText left={left} most={most} full={full} />} />
}

/** How many of an item the player has left to use; null: it is not used up. */
const leftOf = (item: Item, own: Own) => (item.what === 'pickaxe' ? null : item.what === 'bomb' ? own.bombs : countOf(own.bag, item.kind))

function Picture({ src, className = 'size-9' }: { src?: string; className?: string }) {
  return src && <img src={src} alt="" draggable={false} className={cn('pointer-events-none [image-rendering:pixelated]', className)} />
}

/** The nine things at hand, the one in hand lit. */
function Hotbar({ slots, at, own, pictureOf, isNumbered, onTake, className }: { slots: readonly Item[]; at: number; own: Own; pictureOf: (item: Item) => string | undefined; isNumbered: boolean; onTake: (slot: number) => void; className?: string }) {
  return (
    <GlassButtonGroup size="lg" aria-label={t('weat.pack.hotbar')} className={cn(PLACES, className)}>
      {slots.map((item, i) => {
        const left = leftOf(item, own)
        return (
          <GlassButtonGroupItem key={i} aria-label={itemName(item)} aria-pressed={i === at} aria-keyshortcuts={`${i + 1}`} className={cn('relative w-full min-w-0', placeLook(i === at))} onMouseDown={keepNoFocus} onClick={() => onTake(i)}>
            <Picture src={pictureOf(item)} className={cn('size-9 max-w-full object-contain', left === 0 && 'grayscale')} />
            {isNumbered && <span className="absolute top-1 left-1.5 text-[11px] leading-none font-medium tabular-nums opacity-70">{i + 1}</span>}
            {left !== null && <span className={cn('absolute right-1 bottom-1 text-[11px] leading-none font-semibold tabular-nums', i === at ? 'pixel-outline [--outline:var(--chosen)]' : COUNT, i !== at && left === 0 && 'text-destructive')}>{left}</span>}
          </GlassButtonGroupItem>
        )
      })}
    </GlassButtonGroup>
  )
}
/** A count lies over its thing's picture: edged, to be read on any. */
const COUNT = 'pixel-outline [--outline:var(--secondary)]'

function Things({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="grid grid-cols-2 gap-2 sm:grid-cols-3 landscape-phone:grid-cols-3">
      {children}
    </div>
  )
}

function Thing({ name, note, isOn, isLacked, picture, onPick }: { name: string; note?: string; isOn: boolean; isLacked: boolean; picture: ReactNode; onPick: () => void }) {
  return (
    <GlassButton size="lg" aria-pressed={isOn} disabled={isLacked} className={cn('min-w-0 justify-start gap-1.5 !pr-3 !pl-1.5', isOn && CHOSEN)} onClick={onPick}>
      {picture}
      <span className="flex min-w-0 flex-col items-start leading-tight">
        <span>{name}</span>
        {note && <span className="max-w-full truncate text-[12px] font-normal tabular-nums opacity-70">{note}</span>}
      </span>
    </GlassButton>
  )
}

/** Code written and not yet run, by its stone: kept while the page is, over the code it was written from. */
const drafts = new Map<string, { from: string; text: string }>()
const BUSY_MS = 3000
const EXAMPLE_OPTIONS = (Object.keys(EXAMPLES) as Example[]).map((k) => ({ value: k, label: EXAMPLES[k].name }))

function CodeStone({ code, play, onClose }: { code: Opened; play: Play; onClose: () => void }) {
  const draft = drafts.get(code.id)
  const [text, setText] = useState(draft && draft.from === code.code ? draft.text : code.code)
  const [isBusy, setIsBusy] = useState(false)
  // (Until the answer to what was asked comes, the error or stopped; or, too far away by then, none.)
  useEffect(() => setIsBusy(false), [code])
  useEffect(() => {
    if (!isBusy) return
    const timer = setTimeout(() => setIsBusy(false), BUSY_MS)
    return () => clearTimeout(timer)
  }, [isBusy])
  const write = (next: string) => {
    setText(next.slice(0, CODE_MAX))
    drafts.set(code.id, { from: code.code, text: next.slice(0, CODE_MAX) })
  }
  const example = EXAMPLE_OPTIONS.find((o) => EXAMPLES[o.value].code === text)?.value ?? null
  return (
    <GlassDialogContent className="flex w-[min(94vw,720px)] flex-col sm:max-w-none">
      <DialogHead
        title={t('weat.build.stone')}
        note={
          <GlassDialogDescription>
            {t.rich(code.isOn ? 'weat.build.isOn' : 'weat.build.isOff', { owner: code.owner })}
          </GlassDialogDescription>
        }
      />
      <div className="flex flex-wrap items-end gap-2">
        <GlassSelect label="" className="min-w-28 flex-1 [&_[data-slot=select-trigger]]:h-12" placeholder={t('weat.build.examples')} options={EXAMPLE_OPTIONS} value={example as string} onValueChange={(v) => void (v && write(EXAMPLES[v as Example].code))} />
        <GlassButton
          size="lg"
          onClick={() =>
            void navigator.clipboard.writeText(GUIDE).then(
              () => notify(t('weat.build.copied')),
              () => notify(t('weat.build.cannotCopy')),
            )
          }
        >
          {t('weat.build.copyForAi')}
        </GlassButton>
        <GlassButton
          size="lg"
          onClick={() =>
            void navigator.clipboard.readText().then(
              (pasted) => write(pasted.replace(/^\s*```\w*\n([\s\S]*?)```\s*$/, '$1')),
              () => notify(t('weat.build.cannotPaste')),
            )
          }
        >
          {t('weat.build.paste')}
        </GlassButton>
      </div>
      <GlassTextarea
        aria-label={t('weat.build.code')}
        value={text}
        onValueChange={write}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        wrap="off"
        className="h-[38dvh] min-h-24 overflow-auto font-mono leading-6 whitespace-pre landscape-phone:h-[34dvh]"
      />
      {(code.error || code.log.length > 0) && (
        <div className="max-h-24 shrink-0 overflow-y-auto font-mono text-[13px] leading-5 whitespace-pre-wrap">
          {code.error && <p className="text-destructive">{code.error}</p>}
          {code.log.map((line, i) => (
            <p key={i} className="text-muted-foreground">
              {line}
            </p>
          ))}
        </div>
      )}
      <GlassDialogFooter className="flex-row flex-wrap justify-end gap-2">
        <GlassButton
          className="text-destructive mr-auto"
          onClick={() => {
            play.raze(code.id)
            onClose()
          }}
        >
          {t('weat.build.raze')}
        </GlassButton>
        <GlassButton disabled={!code.isOn || isBusy} onClick={() => (setIsBusy(true), play.stop(code.id))}>
          {t('weat.build.stop')}
        </GlassButton>
        <GlassButton material="tinted" className={ACCENT} disabled={isBusy || !text.trim()} onClick={() => (setIsBusy(true), play.run(code.id, text))}>
          {t('weat.build.run')}
        </GlassButton>
      </GlassDialogFooter>
    </GlassDialogContent>
  )
}
