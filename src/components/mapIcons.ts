import { ApartmentIcon, BankIcon, Briefcase01Icon, FirstAidKitIcon, FuelStationIcon, GunIcon, Home09Icon, PoliceBadgeIcon, Restaurant01Icon, ShoppingCart02Icon, StethoscopeIcon, Store01Icon, Train01Icon, TShirtIcon, WalkingIcon, WarehouseIcon, Wrench01Icon } from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'

import type { LandmarkKind } from '@/weat/landmarks'

// The kit's icons as a canvas draws them, for Weat's map: each as one path, on a square of 24, to be drawn as a line.

/** The parts of an icon; a circle as a path of its own. */
export const partsOf = (icon: IconSvgElement) => icon.map(([tag, a]) => (tag === 'circle' ? circle(Number(a.cx), Number(a.cy), Number(a.r)) : String(a.d)))
const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`

const ICONS: Record<LandmarkKind, IconSvgElement> = {
  home: Home09Icon,
  flats: ApartmentIcon,
  market: ShoppingCart02Icon,
  fuel: FuelStationIcon,
  guns: GunIcon,
  clothes: TShirtIcon,
  aid: FirstAidKitIcon,
  police: PoliceBadgeIcon,
  station: Train01Icon,
  underpass: WalkingIcon,
  food: Restaurant01Icon,
  garage: Wrench01Icon,
  warehouse: WarehouseIcon,
  office: Briefcase01Icon,
  bank: BankIcon,
  clinic: StethoscopeIcon,
  store: Store01Icon,
}
/** Each trade's own colour, white on it to be read; what is no business has none. */
const COLORS: Partial<Record<LandmarkKind, string>> = {
  market: '#15803d',
  fuel: '#a16207',
  guns: '#7f1d1d',
  clothes: '#a21caf',
  aid: '#dc2626',
  police: '#1d4ed8',
  food: '#ea580c',
  garage: '#64748b',
  warehouse: '#78553a',
  office: '#6d28d9',
  bank: '#4d7c0f',
  clinic: '#db2777',
  store: '#0e7490',
}
export const colorOf = (kind: LandmarkKind) => COLORS[kind]
const paths = new Map<LandmarkKind, Path2D>()
/** (Made as it is first drawn: a server has none.) */
export function pathOf(kind: LandmarkKind) {
  const path = paths.get(kind) ?? new Path2D(partsOf(ICONS[kind]).join(''))
  paths.set(kind, path)
  return path
}
