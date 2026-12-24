import { colourOf } from '@/components/colours'
import type { LandmarkKind } from '@/weat/landmarks'

/** Each trade's own colour, white on it to be read; what is no business, or shut, has none. */
const COLOURED: readonly LandmarkKind[] = ['fuel', 'guns', 'alliance', 'aid', 'police', 'food', 'garage', 'warehouse', 'office', 'bank', 'clinic', 'store']
export const colorOf = (kind: LandmarkKind) => (COLOURED.includes(kind) ? colourOf(`map-${kind}`) : undefined)
