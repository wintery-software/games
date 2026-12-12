# wintery.io games

Astro 7 with React islands and Tailwind CSS v4, served as a Cloudflare Worker. Game logic is in `src/game`, React UI in `src/components`, pages in `src/pages`, tests in `test` (Vitest).

## UI: Liquid Glass UI

Every control on the site comes from Liquid Glass UI, in `src/components/liquid-glass`.

- Docs: https://liquidglass.onemorethink.dev. Each page also exists as Markdown at `/docs/<page>.md`, and `/llms-full.txt` holds all of them. Read the component's page before using it, and copy how its examples call it.
- Skill: `bilalgursen/liquid-glass` (`npx skills add bilalgursen/liquid-glass`). Use it for any UI work: it says which component fits a need, and how to lay out a row or a screen. If it is not installed, read its `SKILL.md` and `references/layout.md` at https://github.com/bilalgursen/liquid-glass/tree/main/skills/liquid-glass.
- Never edit files in `src/components/liquid-glass`, and never write a glass effect of your own. Customise only through documented props, `className` (`bg-*`, `text-*`, width, position) and `--glass-tint`.
- Pick the component by what it holds: a value among several is `GlassSelect`; a few plain actions are `GlassDropdownMenu`; checkbox or radio items, groups or submenus are `GlassMenu` (the settings menu); a little more about one control is `GlassPopover`; a task the page waits on is `GlassDialog`.
- One height per row, 40 or 48 px, set with `size`. Never override a control's height or scale it. A row with a `GlassSelect` is a 48 px row.
- Icons come from Hugeicons, as in the kit's docs: `<HugeiconsIcon icon={…Icon} />` from `@hugeicons/react` and `@hugeicons/core-free-icons`. Never draw one; a kit control sizes its icon, so set no size inside one.
- An icon alone is round as the docs write it: `GlassButton` with `className="w-10 !px-0"` at `md` (`w-12` at `lg`); `GlassMenuTrigger` and `GlassPopoverTrigger` with `className="w-12 px-0"`. It needs an `aria-label`.
- Keep separate glass controls at least 8 px apart; closer, they melt into one body.
- Use `disabled` on a control that cannot be used, never `opacity-*`.
- Every glass motion plays at the quick tempo: `setGlassTempo('quick')` runs once, in `src/components/ui.tsx`, which every page's island imports. Never pass `tempo` to a component.

## Look and copy

- Colours: slate neutrals, with the sky accent (`sky-700` light, `sky-400` dark).
- No explanatory or filler text in the UI: only what is needed. UI text is Simplified Chinese.

## Checks

- `npx astro sync && npx tsc --noEmit -p .`, `npm test` (about 2 minutes) and `npm run build`. `npm run bench` runs long benchmarks and is not needed for ordinary changes.
- A push to `main` deploys to production through `.github/workflows/ci.yml`. Never push to `main` without being asked, and never run `wrangler deploy` by hand.

## Commits

Conventional Commits, `type(scope): subject`, one kind of change per commit.
