// The computer's level, as the games show it: its face (a smile to a skull), its name, and the controls to choose
// it: a select held upright, a round menu button held sideways.

import { EvilIcon, NeutralIcon, SkullIcon, SmileIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassMenu, GlassMenuContent, GlassMenuGroup, GlassMenuLabel, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { LEVEL_NAME, LEVELS, type Level } from '@/shared/levels'

/** A level's own colour, where it has one: the unbeatable computer's name is a deep red. */
export const LEVEL_TONE: Partial<Record<Level, string>> = { unbeatable: 'text-red-700 dark:text-red-600' }

/** The computer's face at each level, from a smile to a skull. */
export const LEVEL_FACE = { easy: SmileIcon, normal: NeutralIcon, insane: EvilIcon, unbeatable: SkullIcon } satisfies Record<Level, unknown>

export function LevelFace({ level }: { level: Level }) {
  return <HugeiconsIcon icon={LEVEL_FACE[level]} size={16} className="shrink-0" aria-hidden />
}

/** A level's face and name, in its colour. */
export function levelLabel(l: Level, text: string) {
  return (
    <span className={`inline-flex items-center gap-2 ${LEVEL_TONE[l] ?? ''}`}>
      <LevelFace level={l} />
      {text}
    </span>
  )
}

/** The computer's seat before the game, as a lobby has it: who sits there, at what level. */
/** One width for every level, wide enough for the longest: the list opens as wide as the control. */
export function LevelSelect({ level, onLevel, disabled }: { level: Level; onLevel: (l: Level) => void; disabled?: boolean }) {
  return (
    <GlassSelect
      label="电脑难度"
      className={`!w-52 gap-0 [&>:first-child]:sr-only [&>button]:gap-2 ${level === 'unbeatable' ? '[&>button]:!text-red-700 dark:[&>button]:!text-red-600' : ''}`}
      options={LEVELS.map((l) => ({ value: l, label: levelLabel(l, `电脑 (${LEVEL_NAME[l]})`) }))}
      value={level}
      onValueChange={(v) => v && onLevel(v as Level)}
      disabled={disabled}
    />
  )
}

/** The computer's level as its face alone, in a round button (held sideways, in a column; on a narrow screen, in the bar); the levels in a menu. */
export function LevelMenu({ level, onLevel, onCover, side = 'right' }: { level: Level; onLevel: (l: Level) => void; onCover?: (open: boolean) => void; side?: 'left' | 'right' | 'bottom' }) {
  return (
    <GlassMenu onOpenChange={onCover}>
      <GlassMenuTrigger aria-label={`电脑难度 ${LEVEL_NAME[level]}`} className="w-12 px-0">
        {/* The level's colour on the face itself: the glass sets the button's own text colour for its tone. */}
        <HugeiconsIcon icon={LEVEL_FACE[level]} className={LEVEL_TONE[level] ?? ''} />
      </GlassMenuTrigger>
      <GlassMenuContent side={side} align="center">
        <GlassMenuGroup>
          <GlassMenuLabel>电脑难度</GlassMenuLabel>
          <GlassMenuRadioGroup value={level} onValueChange={(v) => v && onLevel(v as Level)}>
            {LEVELS.map((l) => (
              // A level picked closes the menu, as the select does held upright.
              <GlassMenuRadioItem key={l} value={l} closeOnSelect>
                {levelLabel(l, LEVEL_NAME[l])}
              </GlassMenuRadioItem>
            ))}
          </GlassMenuRadioGroup>
        </GlassMenuGroup>
      </GlassMenuContent>
    </GlassMenu>
  )
}
