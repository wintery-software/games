import { type PaneDeed, PanesDialog, type PaneSection } from '@/components/PanesDialog'
import { t } from '@/i18n'

// A game's settings, all in one dialog in two panes (PanesDialog.tsx): the kinds of settings, and the ones of the kind
// chosen (made of SettingsRows.tsx).

/** A kind of settings. */
export type SettingsSection = PaneSection
/** Something done from the settings, under the kinds of them. */
export type SettingsDeed = PaneDeed

export default function SettingsPanel(props: { open: boolean; onOpenChange: (open: boolean) => void; sections: SettingsSection[]; deeds?: SettingsDeed[] }) {
  return <PanesDialog name="settings" title={t('shared.settings.title')} {...props} />
}
