# wintery.io games

Astro 7 with React islands and Tailwind CSS v4, served as a Cloudflare Worker. Pages are in `src/pages`, React UI in `src/components`, tests in `test` (Vitest).

- Each game's logic has a folder: `src/billiards` (eight-ball), `src/cards/blackjack`, `src/cards/doudizhu`, `src/cards/gandengyan` (gan deng yan: 干瞪眼：无限 with skill cards, and 干瞪眼, the classic game without them, `isClassic`), `src/puzzles/anycube`, `src/flash` (the Flash games, listed in `games.json` with the pad's action each key is: the original SWFs in `public/flash`, played in Ruffle, which `scripts/ruffle.mjs` serves from the site; one of version 5 or earlier with text that is not plain ASCII, as every old Chinese game, lists its `encoding` and is served remade in UTF-8 by `scripts/flash-remake.mjs`, which also makes the buttons a game lists in `keyChange` (its own key settings) tell the page, which warns that a key changed breaks the pad). anycube's levels are made by `scripts/anycube-levels.mjs` into `levels.json`; it is played alone, kept in the browser, with no worker. What the card games share is in `src/cards`; what every game shares (rendering, online play, settings, dev tools, the pad a phone plays with: `src/shared/pad.ts` and `src/components/Pad.tsx`) in `src/shared`. Code two games could use goes there, never copied.
- Weat's sounds are in `public/assets/sounds`, each a file named for what it is; `sounds.json` there is their list, and says of each what it is and is to sound like. A file is replaced by one of the same name and nothing else (`src/weat/take.ts` finds how long and loud it is and where it goes round). A new sound gets its entry there and its line in `src/weat/audio/registry.ts` (its file, how loud, how far it is heard, its kind of volume), and is told of through `src/weat/sound.ts`; `npm run sounds` checks them all and writes the `README.md` for whoever makes them. No other game's sounds are used.
- The site's search (`src/components/search.ts`, opened from the menus' top bar) lists every game and every way into one, by its names, the kind of game it is and its tags; a Flash game's come from `games.json`. A new game, or a new way into one, gets its listing there.
- The worker (`worker/`) routes `/api/<game>/<code>(/ws)` to a Durable Object per room: `EightBallRoom` (`billiards.ts`), and `BlackjackTable`, `DoudizhuTable` and `GandengyanTable` (a classic table at `/api/gandengyan-classic/<code>`), all built on `CardTable` (`table.ts`). Renaming a Durable Object class takes a `renamed_classes` migration in `wrangler.toml`.

## UI: Liquid Glass UI

Every control that players use (the menus, the games and all on them) comes from Liquid Glass UI, in `src/components/liquid-glass`. Every other screen is shadcn/ui (below).

The player chooses the look in the settings screen (`src/components/Settings.tsx`): plain, the default, or glass. So the players' screens import every control from `@/components/kit`, never from `liquid-glass` itself: it draws the kit's control, or its plain twin in `src/components/plain.tsx` (shadcn/ui, taking the glass's props), as chosen. A control new to the players' screens gets its twin there and its entry in `kit.tsx`. Weat's screens are drawn in squares, a third look (`pixel`, forced as the others are by `useForcedLook`): the plain controls with a shape class of `src/styles/pixel.css`, which `kit.tsx` gives each, so a screen of Weat's writes no shape of its own; dev panel and back office stay shadcn's. Its letters are in squares too, of a few sizes and one weight: what a text there may be is at the top of `src/styles/pixelText.css` and `src/weat/style.ts` (Text), and `test/pixelText.test.ts` checks it. Whatever is there only for the glass (a kept WebGL drawing buffer, telling the glass a scene has changed, fetching the glass's code) asks `glassOn()` (`src/components/look.ts`) first. The plain look is shadcn/ui's own, not the glass drawn plain: `plain.tsx` gives the controls shadcn's shapes at the kit's heights, and a screen whose glass layout does not suit it lays itself out as shadcn does (`Settings.tsx`: its Field form). Write and check every players' screen in both looks. A screen whose picture changes too fast for glass to read over it (a Flash game) keeps to the plain look, whatever the player chose (`useForcedLook` in `look.ts`).

- Docs: https://liquidglass.onemorethink.dev. Each page also exists as Markdown at `/docs/<page>.md`, and `/llms-full.txt` holds all of them. Read the component's page before using it, and copy how its examples call it.
- Skill: `bilalgursen/liquid-glass` (`npx skills add bilalgursen/liquid-glass`). Use it for any UI work: it says which component fits a need, and how to lay out a row or a screen. If it is not installed, read its `SKILL.md` and `references/layout.md` at https://github.com/bilalgursen/liquid-glass/tree/main/skills/liquid-glass.
- A form, on any screen, is TanStack Form with a zod schema, laid out with shadcn's `Field`, as https://ui.shadcn.com/docs/forms/tanstack-form writes one: a label over each input, and what is wrong with it under it, the server's answer too. A line of text is `TextEntry`.
- Never edit files in `src/components/liquid-glass`, and never write a glass effect of your own. Customise only through documented props, `className` (`bg-*`, `text-*`, width, position) and `--glass-tint`.
- Pick the component by what it holds: a value among several is `GlassSelect`; a few plain actions are `GlassDropdownMenu`; checkbox or radio items, groups or submenus are `GlassMenu` (the settings menu); a little more about one control is `GlassPopover`; a task the page waits on is `GlassDialog`.
- One height per row, 40 or 48 px, set with `size`. Never override a control's height or scale it. A row with a `GlassSelect` is a 48 px row. The one exception is a menu's main button, under the game's name: `xl`, 64 px.
- Icons come from Hugeicons, as in the kit's docs: `<HugeiconsIcon icon={…Icon} />` from `@hugeicons/react` and `@hugeicons/core-free-icons`. Never draw one; a kit control sizes its icon, so set no size inside one.
- An icon that Weat's screens show, its own or a shared part's, is `<Icon icon={…Icon} />` (`src/components/Icon.tsx`), which draws the Hugeicon elsewhere and its twin in squares there: the twin is listed in `src/components/weatIcons.ts`, pixelarticons' own (`pixelarticons.ts`) wherever that library has one, and drawn only where it has none or the place is too small for it.
- An icon alone is round as the docs write it: `GlassButton` with `className="w-10 !px-0"` at `md` (`w-12` at `lg`); `GlassMenuTrigger` and `GlassPopoverTrigger` with `className="w-12 px-0"`. It needs an `aria-label`.
- Keep separate glass controls at least 8 px apart; closer, they melt into one body.
- Use `disabled` on a control that cannot be used, never `opacity-*`.
- Every glass motion plays at the quick tempo: `setGlassTempo('quick')` runs once, in `src/components/ui.tsx`, which every page's island imports. A popover is the one exception: `GlassPopover` takes `tempo="default"`. Pass `tempo` to no other component.
- A game that goes on while its dialogs are open wraps its screen in `FloatingWindows` (`src/components/FloatingWindow.tsx`; Weat does): every `GlassDialog` in it is then a window over the game, dragged by its head, with no backdrop and the game's keys left to the game, docked on a phone. Give each a `data-window` name, under which its place is kept; `alert` is for what must be answered first. Never build another.
- Two renderers draw the glass, chosen for the whole site by `glassRenderer` in `src/config/app.json`: `default`, the kit's own, and `3d`, where the clear glass over a 3D scene is drawn by that scene, in the same frame, with the kit's own shader (`src/shared/glass3d.ts`). Everything else, glass over the page, tinted glass, menus and dialogs, is the kit's in both. It works by itself for any kit control over a scene whose picture goes through `Post` (`src/shared/post.ts`): a game never turns it on, and never draws glass in its own scene. A change to either is checked with both (`?glass=default`, `?glass=3d` on a dev build).
- What the 3d renderer draws lies in the scene's canvas, under all of the page: nothing of the page may lie between a clear glass control and the scene.

## UI off the games: shadcn/ui

Every screen that is not one players use (the dev panel, editors, managers, tools) is plain shadcn/ui, in `src/components/ui`, set up with its CLI as its docs say (https://ui.shadcn.com/docs/installation/astro; `components.json`), in its Rhea style (`base-rhea`: rows sized for a phone held either way, corners neither sharp nor too round).

- Add a component with `npx shadcn@latest add <name>`, and read its page at https://ui.shadcn.com/docs/components first. Never edit files in `src/components/ui`; use the components as their docs do.
- Icons are lucide (`lucide-react`), as in shadcn's docs.
- The screen's root has the class `shadcn` (with `dark` for a dark one): shadcn's radii and border colours hold only inside it, so the glass controls keep theirs (`global.css`).
- Never mix the two kits on one screen.
- What admins manage is a page of the dashboard, in `AdminShell` (`src/components/AdminShell.tsx`; Weat's is `WeatAdmin.tsx`): its name, icon and group are listed there, what is done on it goes in its head (`PageActions`). It shows values as they are, not a field for each; one is changed in a popover beside it, with the control that suits it, and what it comes to in the game is shown with it.
- What an admin may change is by default as a JSON file beside its code has it (`src/weat/economy.json`, `guns.json`, `luck.json`, `numbers.json`, `things.json` (each thing’s own numbers), `alliance.json`, `market.json`, `priceClasses.json`; `src/i18n/tips.json`, `grumbles.json`); the database keeps only what is another than that, and to go back to a default is to take the edit away. A new number is a line in the JSON, never one in a migration, nor written in the code: `test/weatHardcoded.test.ts` fails on one, and lists what may stay and why. What stands otherwise than by default, or is not saved yet, has a dot (`Changed`, by `editOfValue` or the draft's `editOf`): `--edited` and `--unsaved` in `colours.css`; `Backs` under its control takes it back.
- Whatever admins, a script or a timed task change is in the audit log (`worker/audit.ts`; `migrations/0032`), who, when, why and each attribute as it was and is, in the same transaction as the change. The server changes it by `audited` with an act (`actOf`, or `systemAct` for what the site does itself), a page asks for it by `sendAdmin` (`src/components/AuditReason.tsx`), which asks for the reason, and a new table has its triggers in the migration that makes it. The log is only ever added to: nothing changes or deletes a row of it. What is written in it is put into words in `src/weat/auditText.ts`.
- What an admin page tells of time is told of the stretch chosen in its head: `TimeRangePicker` and `useTimeRange` (`src/components/TimeRangePicker.tsx`), kept in the address for every page, offering no more than the data is kept for. Never a fixed number of days, nor another control.
- A long list there is told a page at a time (`src/components/Pages.tsx`), its page in the address: what the server keeps is asked for by the page (`useAskedPages`; the answer is `Paged`, `src/shared/paging.ts`), what the page has all of is cut there (`usePages`), and `PageTurner` is under it. Never one that grows as it is scrolled or by a button. A thing's picture is taken only where it is shown (`useGearPicture`).

## Games: GameBase

Every game's screen is set in `GameBase` (`src/components/GameBase.tsx`). It gives each game the same top bar: the way back at the top left, the settings at the top right (held sideways, the top and the bottom of the bar's column). The bar is GameBase's: a game never puts anything in `BarBack`, `BarMiddle` or `BarEnd`, and adds its own settings through `menu`, under the shared ones. A game never builds these itself:

- The way back: the bar's own back button while nothing is in progress. While a game is in progress (a seat held, or a hand, deal, round or match on), its back button offers to quit the game, which gives up the seat and settles what is in play, and, where the game keeps the player's place while they are gone, to step away for a while. Every game passes `inGame` for this, null while nothing is in progress. Weat has no back button at all (the user's choice, 2026-12-22): its screen is `isBackInMenu` in `nav.ts`, which puts 退出游戏 in the settings menu instead.
- The room's code and its link to share: pass `room` (`{ code, link }`) while others may still join.
- The settings menu: the settings every game shares (sound, and music with `music`; tilt is off for now, `TILT_ENABLED` in `useTilt.ts`) come first, kept in `useSettings()` (`src/components/useSettings.ts`); a game's own items go in `menu`, after them (a game with many gives them as `settings` instead, by kind, and all of the settings are then one dialog in two panes, `SettingsPanel.tsx`, made of `SettingsRows.tsx`: no menu beside it; the two panes themselves, for anything told by kinds, are `PanesDialog.tsx`; a game with a menu of its own opens that dialog from there with `settingsOpen`, and the bar then has no button for it); then 遇到问题 (below), and 刷新, where the site runs as an app and so has no browser’s own (`RefreshPage.tsx`); the account (its name, a new name, signing out) comes last.
- The report of a problem (遇到问题, `ReportProblem.tsx`), in the settings menu before the account: it sends what the page knows then (the device, how smoothly it drew, the screen and the room) to `worker/reports.ts`, read on the admin screen (`/admin/`, `Admin.tsx`, `worker/admin.ts`: the super admin, `SUPER_ADMIN_ID`, names the admins). A game passes `report`: the kinds of problem it has besides the common ones (`src/shared/report.ts`), and where the player is (the level, the table, the seat).
- The status toasts and the dev panel.
- The new version's button (`NewVersion.tsx`; `src/shared/newVersion.ts`): a page of an older version than the site's offers to refresh, and refreshes by itself as it is opened and when the game has nothing on (Weat’s, dropped as a version is put up, only offers it). A game whose play a refresh would spoil says so in `refresh` (`isBusy`), unless it holds its screen (`holdScreen`) meanwhile.

A game hands GameBase its own things to place, in six places named as they lie on a phone held upright: `topLeft`, `top` and `topRight` in the top bar (after the way back, in its middle, before the room's code and the settings), and `bottomLeft`, `bottom` and `bottomRight` in the bar at the foot. Each is given in both its forms, always, as `{ upright, sideways }` (the type `Forms`). Held sideways each place keeps its own, one to one: the top bar becomes the column at the left (top left, top and top right are its top, middle and bottom), the foot the column at the right (bottom left, bottom and bottom right are its top, middle and bottom). A game never puts anything in the bar's slots (`Bar.tsx`) itself.

## Rendering: no hand-drawn light or shadow

The billiards table is drawn in 3D by three.js (`src/billiards/stage.ts`). All light and shade must come
from the engine: lights (`DirectionalLight`, `RectAreaLight`, `HemisphereLight`), the environment map,
real geometry, normal/bump maps and the shadow map.

Never paint lighting or shading by hand. That rules out, for example:

- drawn shadows: dark gradient strips, soft dark spots under objects, fake ambient occlusion;
- drawn highlights, glows or bloom sprites;
- darkening or lightening baked into a texture or a shader's colour to suggest light or depth
  (creases, rolled edges, a pool of light);
- tweaking normals, or turning off a mesh's shadows, to fake the look of the lighting.

A game's effects are the exception (the user's choice, 2026-12-15: 特效放开，做电影级): a skill card's effect, a bomb's blast and the like may glow and bloom, use flipbooks of real fire, smoke and dust, heat-haze distortion, GPU particles and noise-shaded volumes, so long as they are effects passing over the table. The table, the cards and everything that stays on it keep to the rule above, and the light an effect throws on them comes from a real light.

The one thing a scene draws that is not in it is the interface's glass, laid over the finished picture (`src/shared/glass3d.ts`, see Liquid Glass UI): its light is the kit's, and it lights nothing in the scene.

If something looks wrong, fix the scene instead: move or resize the lights, cast and receive shadows
(`castShadow` / `receiveShadow`), refine the geometry, or tune the shadow map. A texture may carry a
material's own colour and pattern (wood figure, cloth nap, ink marks), never light falling on it.

The menus play films of the scenes, not live 3D, from the R2 bucket behind media.wintery.io. After changing what a scene shows, film them again with `npm run film` (`scripts/film.mjs`), upload them with `npm run films:upload` into the next numbered folder, and move `FILMS` in `src/components/Scenes.tsx` to it. A Flash game's scene is the game playing itself (`src/flash/demos.ts`): a new Flash game gets its demo there.

## Layouts

Every game has its own layout for each screen: a computer's, a phone held upright, and a phone held sideways. A new game ships with all three; a phone held sideways never falls back to another layout.

- A phone held sideways is `(orientation: landscape) and (max-height: 540px)`: the `landscape-phone:` variant in CSS (`src/styles/global.css`), and `LANDSCAPE_PHONE_QUERY`, `isLandscapePhone()` and `useLandscapePhone()` in script (`src/components/layout.ts`). Never write the query again.
- Held sideways, a game's top bar becomes a column at the left (`Bar.tsx`): the way back at the top, the settings at the bottom. The game keeps clear of `var(--side)`, the column's right edge: its top things go in a column beside it, its controls in a column at the right, and the table takes the screen's full height between them.
- A game's controls, every button that acts in it (its moves, ready, again, skip, back to one's own view, a seed), go in GameBase's places at the foot: the bar at the foot held upright (the game keeps clear of `var(--foot)`), the column at the right held sideways (it keeps clear of `var(--end)`); none float over the table. The columns are round 48 px icon buttons, stacked. A control that has no upright form, a select or an action button, becomes a round icon button there, with a menu for what the select held. The top bar's middle is for the game's state (whose turn, the seats) and the level chosen before a game.
- A game played with a stick and buttons takes the pad (`usePad` in `src/components/Pad.tsx`), shown only on a touch screen and put away while a keyboard plays, with its item in the settings (a stick or four arrows, kept for every game): it asks for a layout (four or eight ways, its buttons' actions and how they are laid out) and hears which action is held, never keys or icons of its own, and gives the pad the room it leaves at the lower left, off the table, where a thumb calls the stick up. A new action is added to `src/shared/pad.ts` with its name and icon in `Pad.tsx`.
- The site is a full-screen app: no touch on any page is the browser's (no pan, zoom, pull to refresh or rubber-banding, no selection, callout, tap flash or long-press menu). `global.css` and `Layout.astro` do this for every page; a page never turns it back on. Only a scroll container in it, such as a menu, scrolls, and only a field takes text.
- Check each layout on a phone, both ways round, before a game is done.

## Look and copy

- Follow Apple's Human Interface Guidelines.
- Colours: slate neutrals, with the soft candy sky accent: fill `bg-sky-200` (light) / `bg-sky-300` (dark) with `text-sky-950`; accent text `sky-700` light, `sky-300` dark.
- No explanatory or filler text in the UI: only what is needed. UI text is written in formal written Simplified Chinese first, then in the other languages (below).
- Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining.
- Sounds (the user's ear, 2026-12-15): real recordings (CC0), never synthesized imitations or human voices; little echo or reverb; no sharp highs (soften above about 5 kHz); a long sound plays to its end, never cut or pressed down by the next one.
- Gan deng yan's motion never stops dead between steps (the user's rule, 2026-12-15). Where one animation leads into the next (a card flying out, shown, then landing; a card thrown to the table), the first eases out toward rest without reaching it: its speed only nears zero, as an exponential decay does. The next one starts from that exact position and velocity. One continuous curve: no step begins from a standstill or jumps in speed.
- Gan deng yan's card text uses only the terms defined at the top of `src/cards/gandengyan/skills.ts` (点数, 张数, 牌型, 大小, 轮, 回合, 对手…), each for one thing.
- A gan deng yan skill card is data only: its parts (`src/cards/gandengyan/ability.ts`: timing, condition, verb, whom, how many) in `skills.ts`, its text written from them. The table (`game.ts`) and the robots (`bot.ts`) never name a card; a new kind of effect is a new verb there, for every card.

## Languages

What Weat and the shared parts on its screen say is in `src/i18n`: one folder a language (`locales.ts`), the same files and keys in each. How it works is at the top of `src/i18n/index.ts`.

- No text a player reads is written in the code. Write it in `src/i18n/zh-CN/…` and in the same place in `src/i18n/en/…`, and say it with `t('weat.pack.title')`; with values, `t('weat.shop.restock', { minutes: 5 })`, never by joining pieces of text.
- Messages are ICU: a word that changes with a number is `{n, plural, one {# round} other {# rounds}}` where the language has it. On the page `t.rich` draws what is between `<v>` and `</v>` as a value, in the default text colour.
- Call `t` while drawing, never at the top of a module: a table there keeps ids, and its names are messages keyed by them.
- The server sends keys and values, never text.
- English is short, natural and written, in sentence case; titles and buttons in title case. Real names (shops, makers of guns) stay as they are.
- The other languages follow later, all at once, and never hold a change up: until then the page says a message they lack in English (in 繁體中文: 简体中文). `npm run translations` lists what each lacks and what was changed since, `npm run translations -- --done` marks it written.
- `test/i18n.test.ts` fails on a message Chinese or English lacks, and on text in the code.

## Versions

A build is marked with its version, made from its contents (`scripts/version.mjs`). `protocol` in `src/config/app.json` is the number of the language the pages and the worker speak: raise it by one with any change to the online rooms' or Weat's messages that a page already open would not understand, or be understood in; such a page is refused and refreshes at once. For any other change leave it.

Weat's version number (`0.7.12`) follows `src/weat/VERSIONING.md`: the build counts the last figure from the history (`scripts/weat-version.mjs`), never written by hand; a large update raises `minor` in `src/weat/version.json`. The page has it as `WEAT_VERSION` (`src/shared/newVersion.ts`), the worker by `weatVersion(env)` (`worker/weatVersion.ts`).

## Checks

- `npx astro sync && npx tsc --noEmit -p .`, `npm test` (about 2 minutes) and `npm run build`. `npm run benchmark` runs long benchmarks and is not needed for ordinary changes.
- Test and screenshot pages in a browser that renders on the GPU, never on a software renderer.
- A push to `main` deploys to production through `.github/workflows/ci.yml`. Never push to `main` without being asked, and never run `wrangler deploy` by hand.

## Naming

One name for one thing, the same in every file, written out: no abbreviations of our own (`DDZ`, `CG`).

- Constants are UPPER_SNAKE nouns. A time ends in its unit, `_MS` or `_S`; so do pixels, degrees and radians (`_PX`, `_DEG`, `_RAD`). Lengths in the world are millimetres and carry no unit. A size is `_W`, `_H`, `_L`, `_D` (diameter), `_R` or `_T` (thickness).
- A switch is `X_ENABLED`; any other boolean is `isX`, `hasX` or `canX`. A name says what kind of thing it holds when that is not a plain value: `DEV_CONFIG`, `SOLO_SEAT`, `LANDSCAPE_PHONE_QUERY`.
- Names in a game's folder carry no game prefix (`Info`, `Player`); outside it they carry its full name (`DoudizhuRoom`, `blackjackTuning`, `eightBallOnline`).
- Environment variables: `PUBLIC_` for what the client reads, `DEV_` for what only a dev machine has; a switch is `_ENABLED=1`.
- Browser storage keys are `games:<name>`. Renaming one reads the old key too, so no one loses what was kept.
- Files: components `PascalCase.tsx`, hooks `useX.ts`, other modules `camelCase.ts` named for what they hold, tests `<module>.test.ts`, scripts `kebab-case.mjs`.

## Commits

Conventional Commits, `type(scope): subject`, one kind of change per commit.
