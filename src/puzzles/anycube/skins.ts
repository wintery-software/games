// The one who plays anycube: a head, a cube itself, its six faces drawn in big pixels. A skin is those six
// faces, each eight pixels square, a letter a pixel from the skin's own colours. More skins are only more data.
//
// The default one is nobody in particular: short brown hair, two dot eyes, a small mouth.

export type Skin = {
  name: string
  /** Each letter's colour. */
  colors: Record<string, string>
  /** The faces, as they lie looking at each: front (the way it goes), back, left, right, top, bottom; eight rows of eight. */
  faces: { front: string[]; back: string[]; left: string[]; right: string[]; top: string[]; bottom: string[] }
  /** The front with its eyes shut, for it to blink. */
  blink: string[]
  /** How rough each letter's stuff is (0–1), skin and hair alike unless said. */
  rough?: Record<string, number>
}

const PASSERBY: Skin = {
  name: '路人',
  colors: { h: '#4a3426', k: '#3a281d', s: '#e9b892', t: '#d9a27c', e: '#1d1a1a', m: '#b5675a' },
  rough: { h: 0.75, k: 0.75, s: 0.55, t: 0.55, e: 0.3, m: 0.45 },
  faces: {
    front: [
      'hhhhhhhh',
      'hhhkhhhh',
      'hssssssh',
      'ssssssss',
      'sesssses',
      'ssssssss',
      'sssmmsss',
      'tsssssst',
    ],
    back: ['hhhhhhhh', 'hhkhhhhh', 'hhhhhhkh', 'hhhhhhhh', 'hkhhhhhh', 'hhhhhhhh', 'tttttttt', 'tttttttt'],
    left: ['hhhhhhhh', 'hhhhhkhh', 'hhhhhsss', 'hhhhssss', 'hhhsssss', 'hhhsssss', 'tttsssss', 'tttttttt'],
    right: ['hhhhhhhh', 'hhkhhhhh', 'ssshhhhh', 'sssshhhh', 'ssssshhh', 'ssssshhh', 'sssssttt', 'tttttttt'],
    top: ['hhhhhhhh', 'hhhkhhhh', 'hhhhhhhh', 'hkhhhhkh', 'hhhhhhhh', 'hhhhkhhh', 'hhhhhhhh', 'hhkhhhhh'],
    bottom: ['tttttttt', 'tttttttt', 'tttttttt', 'tttttttt', 'tttttttt', 'tttttttt', 'tttttttt', 'tttttttt'],
  },
  blink: ['hhhhhhhh', 'hhhkhhhh', 'hssssssh', 'ssssssss', 'skssssks', 'ssssssss', 'sssmmsss', 'tsssssst'],
}

export const SKINS: Skin[] = [PASSERBY]

export const DEFAULT_SKIN = PASSERBY
