// How all of Weat's screen looks: one style, for every part of it.
//
// Shapes. All of it is in squares of 2 px, as the world is, and nothing is rounded, nor are the letters (Text, below).
// Each shape is drawn once, in styles/pixel.css, and the kit gives its controls theirs (look.ts, `pixel`): what is opened, a panel, has corners of three steps; a button is a block, lit above and dark below, that goes down as
// it is pressed; a place for a thing is a hollow in a tray; a bar is a trough. What a screen draws by itself takes
// them from here: GROUND, LABEL, BLOCK, BAR. Round, and in squares too (components/Disc.tsx), is only what turns: the
// small map, the stick, and the ring round what takes its time (ring.ts).
// Ground. All that lies over the world is on GROUND, a panel's own: dark, opaque, a light line and a dark one round it.
// A button is the kit's, on its own grey, over the world and in a panel alike: `w-12 !px-0` with an icon alone, 40 px in
// a panel. No other grounds, no white, no slate.
// Told of in the game. What happens to the player, or is so now (a death, a blow, what they did), is words over the
// world, with no panel, no ground and no dialog (the user's choice, 2026-12-23): it comes once what it tells of has
// been seen, fades in and out, and the picture is darkened or drained of colour where the words must be read. A panel
// is only for what the player opens or chooses in. What is said to the player says 你, never 您.
// Panels. Each is a window over the game, which goes on: no backdrop, dragged by its head, several at once
// (components/FloatingWindow.tsx: a GlassDialog here is one by itself, named by `data-window`). Only what must be
// answered before anything else is an `alert`. On a phone a window is docked, at the top or at the right, and what it
// holds scrolls.
// Words. Short, each saying one thing: no comma where the words can do without one, and no full stop after a line.
// To close: in a panel DialogHead's X, bare, with no ring; over a map, a button as the others there.
// Text. One face, in squares (the user's choice, 2026-12-24; styles/pixelText.css), its numbers `tabular-nums`; one of the
// sizes below, which come out on the page as near to it as whole pixels of the screen allow: a size of one's own, or a
// `scale`, blurs it. It has one weight: what stands out does so by its colour or its size, never by being bold. Words over the
// world have an outline (`pixel-outline`), never a stroke. A sign the font lacks is said with another, `-` and `>`
// (test/pixelText.test.ts), and what is moved by script is put on `wholePixel`s (shared/pixelText.ts).
// Buttons in a panel are words alone; over the world, an icon alone. An icon is asked for by its Hugeicon (components/Icon.tsx) and drawn in squares, as large as its
// picture is (components/weatIcons.ts): no size is set. As few words as will do.
// Colour. Every colour is a variable of styles/colours.css or shadcn's, named by what it means; none is written out, nor
// Tailwind's own by its shade, in a class, a style or a canvas (the user's rule, 2026-12-23; test/interfaceColours.test.ts):
// a new one gets its variable there. CHOSEN (accent.ts) for the one picked, ACCENT for the one to press, `destructive`
// for harm and what cannot be had.
// Values. A value put into words is in the default text colour (VALUE), its unit too, and the words round it are muted
// (WORDS, or NOTE for a small line): in 等级 4 the 4 alone stands out. One whose colour means something keeps it (how good a
// thing is, a warning, what a bed gives back); on the accent's ground all is in the accent's text; and a sentence told
// whole, as a toast is, is in the default colour.

export const GROUND = 'pixel-label text-popover-foreground'
/** A button's block, where a picture of one is drawn: with a `bg-` class for its colour. */
export const BLOCK = 'pixel-button bg-secondary text-secondary-foreground'
/** Only told, over the world: a name, a number. */
export const LABEL = `${GROUND} px-2 py-1 text-[13px] leading-4 font-medium whitespace-nowrap tabular-nums`
/** One of the LABELs in the corner at the top left: smaller held sideways, to fit the column. */
export const CORNER = 'landscape-phone:px-1.5 landscape-phone:py-0.5 landscape-phone:text-[11px] landscape-phone:leading-4'

/** Words with no ground, over the world: a line of the ground's colour round each letter. */
export const OVER = 'text-popover-foreground pixel-outline [--outline:var(--popover)]'
/** The same for what is there but a moment, to be read at a glance. */
export const OVER_BRIEFLY = 'text-popover-foreground pixel-outline-wide [--outline:var(--popover)]'
/** The same over a picture that may be light under them, darkened: a soft edge. */
export const EDGED = '[--edge:color-mix(in_oklab,var(--scrim)_80%,transparent)] [text-shadow:0_0_2px_var(--edge),0_1px_10px_var(--edge)]'
/** A number that something makes better, or worse. */
export const BETTER = 'text-good'
export const WORSE = 'text-destructive'

/** A bar: what it runs in, and what of it is full (its colour is its own). */
export const BAR = 'pixel-bar overflow-hidden'
export const FULL = 'pixel-fill'
/** One laid over a picture, with no line round it. */
export const BARE_BAR = 'overflow-hidden bg-foreground/15'
/** The key that does a thing, after its name. */
export const KEY = 'bg-current/15 px-1 text-[11px] leading-4 font-semibold'

/** What there is to do with a thing, after its name; and what there is not, now. */
export const OFFER = 'ml-1.5 text-highlight'
export const NO_OFFER = 'ml-1.5 text-muted-foreground'
/** Something small, found by a finger 8 px round it too. */
export const REACH = "pointer-coarse:before:absolute pointer-coarse:before:-inset-2 pointer-coarse:before:content-['']"

/** A value in words, and the words round one. */
export const VALUE = 'text-foreground'
export const WORDS = 'text-muted-foreground'

/** What a panel comes to, in a number; the name of the thing picked; what is read; what is told beside it; a count on a picture. (A panel's title is the kit's.) */
export const FIGURE = 'text-[20px] leading-7 font-semibold whitespace-nowrap tabular-nums'
export const NAME = 'text-[15px] leading-6 font-semibold'
export const BODY = 'text-[15px] leading-6'
export const NOTE = `text-[13px] leading-4 ${WORDS} tabular-nums`
/** A thing's name where there may be little room for it: all of it, on as many lines as it takes, broken between its words. */
export const WHOLE = 'min-w-0 break-keep wrap-anywhere whitespace-normal'
export const SMALL = 'text-[11px] leading-none font-semibold tabular-nums'

/** A panel's width and room: one that asks or tells one thing, and one that holds things. On a phone it is nearly all of the screen. */
export const PANEL_SMALL = 'w-[min(92vw,400px)]'
export const PANEL = 'max-h-[82dvh] w-[min(94vw,680px)] overflow-y-auto max-sm:px-3 sm:max-w-none landscape-phone:max-h-[calc(100dvh-1rem)] landscape-phone:gap-2 landscape-phone:py-3'
/** What there is to pick from (`PICKED_FROM`) and the one picked (`PICKED`), in a window: side by side, or, in a narrow one, one row of it over the one picked. Each scrolls by itself. (In a window too low for one row, a line of what is told and what is done with it, the whole of it scrolls.) */
export const PICKING = 'flex flex-1 flex-col gap-3 @xl:min-h-0 @xl:flex-row landscape-phone:min-h-0 landscape-phone:flex-row'
export const PICKED_FROM = 'grid shrink-0 auto-cols-[7.5rem] grid-flow-col auto-rows-min gap-2 overflow-x-auto overflow-y-hidden overscroll-contain @xl:min-h-0 @xl:flex-1 @xl:auto-cols-auto @xl:grid-flow-row @xl:grid-cols-3 @xl:overflow-x-hidden @xl:overflow-y-auto landscape-phone:min-h-0 landscape-phone:flex-1 landscape-phone:auto-cols-auto landscape-phone:grid-flow-row landscape-phone:grid-cols-3 landscape-phone:overflow-x-hidden landscape-phone:overflow-y-auto'
/** The one picked: its name, what is told of it (`PICKED_TOLD`: as much as there is room for, the rest scrolled), and, always in sight under that, what is done with it. */
export const PICKED = 'flex flex-1 flex-col gap-3 @xl:w-72 @xl:flex-none landscape-phone:w-76 landscape-phone:flex-none landscape-phone:gap-2'
export const PICKED_TOLD = 'h-0 min-h-10 grow overflow-y-auto overscroll-contain'
/** One of what there is to pick from. */
export const PICK = '!h-auto min-w-0 flex-col justify-start gap-1 !px-2 py-2.5 max-sm:py-1.5'
