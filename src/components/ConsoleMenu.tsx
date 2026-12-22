import {
  type CSSProperties,
  Fragment,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { type Art, artSrc } from "@/components/art";
import { Front } from "@/components/Bar";
import {
  GlassButton,
  GlassCard,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/kit";
import { launch } from "@/components/launch";
import { useLandscapePhone } from "@/components/layout";
import { type Scene, useScene } from "@/components/Scenes";
import { uiSound } from "@/components/uiSound";
import { useNav } from "@/components/useNav";
import { useSwipe } from "@/components/useSwipe";
import { ACCENT } from "@/components/accent";

// A console's menu, the whole screen of it: a row of tiles, the picked one's own scene playing behind
// everything (Scenes.tsx, kept for every menu), its name large, a button to start it and cards for its
// other ways to play. The home page lists the rooms (台球, 棋牌) and each room lists its games.

export type { Scene };

export type Activity = { href: string; title: string; note?: string; art: Art };

export type Entry = {
  id: string;
  name: string;
  art: Art;
  /** The tile's own colour behind its icon (a class). */
  tile: string;
  scene: Scene;
  /** The large button: what it says and opens (`isLocked`: not yet open to the player). */
  start: { label: string; href: string; isLocked?: boolean };
  /** A line under the name, if it needs one. */
  note?: string;
  /** A game played level by level: how many, and where each opens. Picked beside the large button. */
  levels?: { count: number; href: (level: number) => string };
  activities: Activity[];
};

// Clear of the notch and the rounded corners held sideways, as the top bar is (Bar.tsx).
const PAD =
  "pr-[max(4vw,20px,env(safe-area-inset-right))] pl-[max(4vw,20px,env(safe-area-inset-left))]";

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/** `back`: where Escape (or a gamepad's B) goes up to. */
export default function ConsoleMenu({
  entries,
  back,
}: {
  entries: Entry[];
  back?: string;
}) {
  const [selected, setSelected] = useState(0);
  // Something opened: the scenes rest, so the next screen is made the sooner.
  const [leaving, setLeaving] = useState(false);
  const [isPicking, setPicking] = useState(false);
  // Held sideways, the levels' buttons smaller, so their rows fit the dialog's height.
  const sideways = useLandscapePhone();
  const root = useRef<HTMLDivElement>(null);
  const entry = entries[selected];
  // Which entry was picked when a tile was pressed: pressing focuses the tile, which picks it, before the click.
  const pressedFrom = useRef<number | null>(null);
  // Kept after it is left (App.tsx): in front again, as it was, its scene playing again.
  const front = useContext(Front);
  useEffect(() => {
    if (front) setLeaving(false);
  }, [front]);
  useScene(entry.scene, leaving);
  useNav(back, front);
  // A swipe across the screen: the next entry, or the one before; none past the ends.
  const words = useRef<HTMLDivElement>(null);
  useSwipe(root, words, {
    on: front && entries.length > 1,
    can: (dir) => !!entries[selected + dir],
    onSwipe: (dir) => {
      uiSound("move");
      setSelected(selected + dir);
      // (The keys go on from there.)
      root.current
        ?.querySelectorAll<HTMLElement>("nav [data-nav]")
        [selected + dir]?.focus({ preventScroll: true });
    },
  });

  useEffect(() => {
    root.current
      ?.querySelector<HTMLElement>("[data-nav]")
      ?.focus({ preventScroll: true });
  }, []);

  /** The picked tile's icon, which comes forward when something is opened. */
  const tileIcon = useRef<HTMLSpanElement>(null);
  // More than three tiles do not fit a phone held upright with the picked one's name beside it: there the
  // others are smaller and closer, and the name is only the large one below.
  const isCrowded = entries.length > 3;
  // More than four do not fit it even so: the others share the width the picked one (smaller too) leaves them.
  const isPacked = entries.length > 4;
  const open = (href: string, from: HTMLElement | null) => {
    if (launch(href, from)) setLeaving(true);
  };

  return (
    <div
      ref={root}
      className="relative isolate flex h-dvh flex-col overflow-hidden"
    >
      {/* Over the picked entry's scene (Scenes.tsx), behind everything here. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        {/* Shade only where the words are, so they read over the scene; never a frame round it. */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#040303]/80 via-[#040303]/35 via-30% to-transparent to-55% max-lg:hidden" />
        <div className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-[#040303]/85 via-[#040303]/60 via-45% to-transparent lg:h-[40%]" />
        {/* From the page's own colour at the very top (nav.ts SCREENS: the status bar's, on an iPhone app). */}
        <div className="absolute inset-x-0 top-0 h-[22%] bg-gradient-to-b from-[#040303] to-transparent" />
      </div>

      {/* Room for the top bar (Bar.tsx): the way back, or the site's name. */}
      <div aria-hidden className="h-(--bar) shrink-0" />

      <nav
        aria-label="游戏"
        className={`${PAD} rise mt-[clamp(12px,3vh,40px)] flex shrink-0 items-center ${isPacked ? "gap-1.5 sm:gap-4" : isCrowded ? "gap-3 sm:gap-4" : "gap-4"} landscape-phone:mt-2`}
        style={{ ...d(60), "--tile": `min(60px, calc((100vw - 40px - 80px) / ${entries.length - 1} - 14px))` } as CSSProperties}
      >
        {entries.map((g, i) => {
          const on = i === selected;
          return (
            // A tile only picks its entry: the start button opens it. The picked one's name beside it.
            <Fragment key={g.id}>
              <button
                key={g.id}
                type="button"
                data-nav
                aria-label={g.name}
                aria-pressed={on}
                onFocus={() => setSelected(i)}
                onPointerDown={() => (pressedFrom.current = selected)}
                onClick={() => {
                  const before = pressedFrom.current ?? selected;
                  pressedFrom.current = null;
                  if (before !== i) uiSound("move");
                  setSelected(i);
                }}
                className="group relative shrink-0 rounded-[26px] p-1 outline-none"
              >
                <span
                  aria-hidden
                  className={`pointer-events-none absolute inset-0 rounded-[26px] ring-2 ring-sky-600/80 transition-opacity duration-300 dark:ring-sky-300/80 ${on ? "opacity-100" : "opacity-0"}`}
                />
                {/* Its size changes at once: glass that changes size takes a new picture of the film behind it
                  on every frame, which a phone cannot keep up with (a stutter on each pick). */}
                <GlassCard
                  className={`rounded-[22px] p-[6px] ${on ? `${isPacked ? "size-[72px]" : "size-[88px]"} sm:size-[104px] landscape-phone:size-[80px]` : `${isPacked ? "size-(--tile)" : isCrowded ? "size-[60px]" : "size-[68px]"} sm:size-[80px] landscape-phone:size-[64px]`}`}
                >
                  <span
                    data-icon
                    ref={on ? tileIcon : undefined}
                    className={`grid size-full place-items-center rounded-[17px] ${g.tile}`}
                  >
                    <img
                      src={artSrc(g.art)}
                      alt=""
                      draggable={false}
                      className="size-full transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] group-hover:rotate-[-12deg]"
                    />
                  </span>
                </GlassCard>
              </button>
              {on && (
                <span
                  key={`${entry.id}-name`}
                  className={`tile-name text-[17px] font-semibold tracking-[-0.01em] whitespace-nowrap ${isCrowded ? "max-sm:hidden" : ""}`}
                >
                  {entry.name}
                </span>
              )}
            </Fragment>
          );
        })}
      </nav>

      {/* The words at the bottom; what is left above them is the scene's. */}
      {/* Held sideways, the name and the button at the left and the other ways to play at the right, both at the foot. */}
      <main
        className={`${PAD} flex min-h-0 flex-1 flex-col justify-end pb-[max(clamp(16px,4vh,48px),env(safe-area-inset-bottom))] landscape-phone:flex-row landscape-phone:items-end landscape-phone:justify-between landscape-phone:gap-6`}
      >
        <div className="min-w-0">
          <div ref={words}>
            <h1
              key={entry.id}
              className="rise text-[clamp(44px,min(10vw,9dvh),140px)] leading-[0.9] font-semibold tracking-[-0.05em]"
              style={d(140)}
            >
              {entry.name}
            </h1>
            {entry.note && (
              <p
                key={`${entry.id}-note`}
                className="rise mt-4 text-[15px] text-slate-300"
                style={d(170)}
              >
                {entry.note}
              </p>
            )}
          </div>
          <div
            className="rise mt-[clamp(16px,3vh,32px)] flex gap-3"
            style={d(200)}
          >
            <GlassButton
              size="xl"
              material="tinted"
              data-nav
              onClick={() => open(entry.start.href, tileIcon.current)}
              disabled={entry.start.isLocked}
              className={`min-w-[160px] ${ACCENT}`}
            >
              {entry.start.label}
            </GlassButton>
            {entry.levels && (
              <GlassButton
                size="xl"
                data-nav
                onClick={() => setPicking(true)}
                disabled={entry.start.isLocked}
              >
                选择关卡
              </GlassButton>
            )}
          </div>
        </div>
        {entry.activities.length > 0 && (
          // Two to a row on a phone; on a wider screen, each its own size, side by side.
          <ul
            className="rise mt-[clamp(16px,4vh,48px)] grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:gap-4 landscape-phone:mt-0 landscape-phone:flex-col landscape-phone:flex-nowrap landscape-phone:gap-3"
            style={d(260)}
          >
            {entry.activities.map((a) => (
              <li key={a.href} className="min-w-0">
                <button
                  type="button"
                  data-nav
                  onClick={(e) =>
                    open(a.href, e.currentTarget.querySelector("[data-icon]"))
                  }
                  className="group block w-full rounded-[26px] text-left outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:focus-visible:ring-sky-300"
                >
                  <GlassCard className="flex w-full items-center gap-3 rounded-[26px] p-3 transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] group-hover:-translate-y-1 sm:w-[260px] sm:gap-4 sm:pr-6">
                    <span
                      data-icon
                      className={`grid size-12 shrink-0 place-items-center rounded-[14px] sm:size-14 sm:rounded-[16px] ${entry.tile}`}
                    >
                      <img
                        src={artSrc(a.art)}
                        alt=""
                        draggable={false}
                        className="size-full"
                      />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[16px] font-semibold tracking-[-0.01em]">
                        {a.title}
                      </span>
                      {a.note && (
                        <span className="block text-[13px] opacity-60">
                          {a.note}
                        </span>
                      )}
                    </span>
                  </GlassCard>
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
      {entry.levels && (
        <GlassDialog open={isPicking} onOpenChange={setPicking}>
          <GlassDialogContent className="w-[min(92vw,376px)] landscape-phone:w-[min(90vw,616px)]">
            <GlassDialogTitle>选择关卡</GlassDialogTitle>
            <div className="mt-4 grid grid-cols-6 gap-2 landscape-phone:grid-cols-10">
              {Array.from({ length: entry.levels.count }, (_, i) => (
                <GlassButton
                  key={i}
                  size={sideways ? "md" : "lg"}
                  className="w-full !px-0"
                  onClick={() => {
                    setPicking(false);
                    open(entry.levels!.href(i + 1), tileIcon.current);
                  }}
                >
                  {i + 1}
                </GlassButton>
              ))}
            </div>
            <GlassDialogFooter>
              <GlassDialogClose>取消</GlassDialogClose>
            </GlassDialogFooter>
          </GlassDialogContent>
        </GlassDialog>
      )}
    </div>
  );
}
