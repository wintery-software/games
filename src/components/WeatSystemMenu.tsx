import { GlassButton, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/kit'
import { t } from '@/i18n'

// What Escape brings up with nothing else open, as in an MMORPG; where there is no keyboard, the gear in the corner
// (WeatMenu.tsx). The game goes on behind it. Only what is of the game as a whole is here: the player's own screens have
// their entries in the corner.

/** Each does one thing, and the menu is gone. */
export function SystemMenu({ open, onOpenChange, onSettings, onLessons, onUnstick, onEndLife, onQuit }: { open: boolean; onOpenChange: (is: boolean) => void } & Record<'onSettings' | 'onLessons' | 'onUnstick' | 'onEndLife' | 'onQuit', () => void>) {
  const entries = [
    { name: t('weat.menu.resume') },
    { name: t('shared.settings.title'), does: onSettings },
    { name: t('weat.menu.keys'), does: onLessons },
    { name: t('weat.menu.unstick'), does: onUnstick },
    { name: t('weat.menu.endLife'), does: onEndLife, className: 'text-destructive' },
    { name: t('shared.do.quit'), does: onQuit },
  ]
  return (
    <GlassDialog data-window="menu" open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent className="!w-60 gap-2 overflow-y-auto p-4 landscape-phone:!w-80 landscape-phone:grid-cols-2">
        <GlassDialogTitle className="sr-only">{t('weat.hud.menu')}</GlassDialogTitle>
        {entries.map(({ name, does, className }) => (
          <GlassButton key={name} size="lg" className={className} onClick={() => (onOpenChange(false), does?.())}>
            {name}
          </GlassButton>
        ))}
      </GlassDialogContent>
    </GlassDialog>
  )
}

/** Before a player ends their life: what it takes from them. */
export function EndLifeDialog({ open, onOpenChange, onEndLife }: { open: boolean; onOpenChange: (is: boolean) => void; onEndLife: () => void }) {
  return (
    <GlassDialog alert open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent>
        <GlassDialogTitle>{t('weat.menu.endLifeAsk')}</GlassDialogTitle>
        <GlassDialogDescription>{t('weat.menu.endLifeText')}</GlassDialogDescription>
        <GlassDialogFooter>
          <GlassDialogClose>{t('shared.do.cancel')}</GlassDialogClose>
          <GlassDialogClose variant="destructive" onClick={onEndLife}>
            {t('weat.menu.endLife')}
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
