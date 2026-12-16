// The one who plays anycube: a head, a cube itself, its six faces drawn in big pixels. A skin is those six
// faces, each eight pixels square, a letter a pixel from the skin's own colours. More skins are only more data.
//
// The default one is nobody in particular: short brown hair, two dot eyes, a small mouth; it is free, the others are
// bought with chips (worker/shop.ts). The one who plays is called Cubico; a skin is never called so where players read.

export type Skin = {
  /** Its name in the shop (`anycube/<id>`, worker/shop.ts) and in the browser's storage: never changed. */
  id: string
  /** Its name shown: 「Cubico · 路人」. */
  name: string
  /** What it costs in chips: 0, free. */
  price: number
  /** Each letter's colour. */
  colors: Record<string, string>
  /** The faces, as they lie looking at each: front (the way it goes), back, left, right, top, bottom; eight rows of eight. */
  faces: { front: string[]; back: string[]; left: string[]; right: string[]; top: string[]; bottom: string[] }
  /** The front with its eyes shut, for it to blink. */
  blink: string[]
  /** How rough each letter's stuff is (0–1), skin and hair alike unless said. */
  rough?: Record<string, number>
  /** Black through and through: no light on it, none off it, its faces and edges not to be told apart. */
  isVoid?: boolean
}

const PASSERBY: Skin = {
  id: 'passerby',
  name: '路人',
  price: 0,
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

const GOLDEN: Skin = {
  id: 'golden',
  name: '金毛',
  price: 1000,
  colors: { y: '#c99a5b', l: '#e2c08a', d: '#a87b44', n: '#2b2522', e: '#2b2522', p: '#c98a84' },
  faces: {
    front: ['yyyyyyyy', 'yyyllyyy', 'dyyllyyd', 'dyyyyyyd', 'deyllyed', 'dyllllyd', 'dylnnlyd', 'yllpplly'],
    back: ['yyyyyyyy', 'yyyyyyyy', 'yydyyyyy', 'yyyyyydy', 'yyyyyyyy', 'ydyyyyyy', 'yyyyyyyy', 'llllllll'],
    left: ['yyyyyyyy', 'yyyyyyyy', 'yddddyyy', 'yddddyyy', 'yddddyyl', 'yyddyyll', 'yyyyylll', 'llllllll'],
    right: ['yyyyyyyy', 'yyyyyyyy', 'yyyddddy', 'yyyddddy', 'lyyddddy', 'llyyddyy', 'lllyyyyy', 'llllllll'],
    top: ['yyyyyyyy', 'yyyyyyyy', 'yyylyyyy', 'yylyyyyy', 'yyyyyyyy', 'yyyyylyy', 'yyyyyyyy', 'yyyyyyyy'],
    bottom: ['llllllll', 'llllllll', 'llllllll', 'llllllll', 'llllllll', 'llllllll', 'llllllll', 'llllllll'],
  },
  blink: ['yyyyyyyy', 'yyyllyyy', 'dyyllyyd', 'dyyyyyyd', 'ddyllydd', 'dyllllyd', 'dylnnlyd', 'yllpplly'],
}

const GIRL: Skin = {
  id: 'girl',
  name: '路人女孩',
  price: 1000,
  colors: { h: '#5a4030', k: '#47321f', s: '#ecc2a0', t: '#dcac8a', e: '#1d1a1a', m: '#bb7368' },
  faces: {
    front: ['hhhhhhhh', 'hhhhhkhh', 'hhhhssss', 'hssssssh', 'hesssseh', 'hssssssh', 'hssmmssh', 'hhsssshh'],
    back: ['hhhhhhhh', 'hhkhhhhh', 'hhhhhhkh', 'hhhhhhhh', 'hkhhhhhh', 'hhhhhkhh', 'hhhhhhhh', 'hhhhhhhh'],
    left: ['hhhhhhhh', 'hhhhhhhh', 'hhhhhhss', 'hhhhhsss', 'hhhhhsss', 'hhhhhsss', 'hhhhhsss', 'hhhhhhss'],
    right: ['hhhhhhhh', 'hhhhhhhh', 'sshhhhhh', 'ssshhhhh', 'ssshhhhh', 'ssshhhhh', 'ssshhhhh', 'sshhhhhh'],
    top: ['hhhhhhhh', 'hhhhhhhh', 'hhhhkhhh', 'hhhhkhhh', 'hhhhkhhh', 'hhhhkhhh', 'hhhhhhhh', 'hhhhhhhh'],
    bottom: ['hhhhhhss', 'hhhhhhss', 'hhhhhhss', 'hhhhhhss', 'hhhhhhss', 'hhhhhhss', 'hhhhhhss', 'hhhhhhss'],
  },
  blink: ['hhhhhhhh', 'hhhhhkhh', 'hhhhssss', 'hssssssh', 'hksssskh', 'hssssssh', 'hssmmssh', 'hhsssshh'],
}

const CUTE: Skin = {
  id: 'cute',
  name: '可爱女孩',
  price: 1000,
  colors: { c: '#8a5a3c', k: '#6f4630', f: '#d9c48a', s: '#f2cdb0', e: '#2a2020', b: '#e3a99a', m: '#c27a70' },
  faces: {
    front: ['cccccccc', 'cfcccccc', 'ccsccscc', 'cssssssc', 'cessssec', 'cessssec', 'cbsmmsbc', 'ccsssscc'],
    back: ['cccccccc', 'ccckcccc', 'cccccccc', 'cckccccc', 'cccccccc', 'ckcccckc', 'cccccccc', 'cccccccc'],
    left: ['cccccccc', 'cccccccc', 'ccccccss', 'cccccsss', 'cccccsss', 'cccccsss', 'cccccsss', 'ccccccss'],
    right: ['cccccccc', 'cccccccc', 'sscccccc', 'sssccccc', 'sssccccc', 'sssccccc', 'sssccccc', 'sscccccc'],
    top: ['cccccccc', 'ckkccccc', 'ckkccccc', 'cccccccc', 'cccccccc', 'ccccckkc', 'ccccckkc', 'cccccccc'],
    bottom: ['ccccccss', 'ccccccss', 'ccccccss', 'ccccccss', 'ccccccss', 'ccccccss', 'ccccccss', 'ccccccss'],
  },
  blink: ['cccccccc', 'cfcccccc', 'ccsccscc', 'cssssssc', 'cksssskc', 'cksssskc', 'cbsmmsbc', 'ccsssscc'],
}

const PINK: Skin = {
  id: 'pink',
  name: '粉发女孩',
  price: 1000,
  colors: { p: '#d4a5ae', q: '#bf8e98', s: '#f0cbb0', t: '#e0b394', e: '#2a2024', m: '#b97a78' },
  faces: {
    front: ['pppppppp', 'pppqpppp', 'ppqpppqp', 'pssssssp', 'pessssep', 'pssssssp', 'pssmmssp', 'ppsssspp'],
    back: ['pppppppp', 'ppqppppp', 'ppppppqp', 'pppppppp', 'pqpppppp', 'pppppqpp', 'pppppppp', 'pppppppp'],
    left: ['pppppppp', 'pppppppp', 'ppppppps', 'pppppsss', 'pppppsss', 'pppppsss', 'pppppsss', 'ppppppss'],
    right: ['pppppppp', 'pppppppp', 'sppppppp', 'sssppppp', 'sssppppp', 'sssppppp', 'sssppppp', 'sspppppp'],
    top: ['pppppppp', 'pppqpppp', 'pppqpppp', 'pppqpppp', 'pppqpppp', 'pppqpppp', 'pppppppp', 'pppppppp'],
    bottom: ['ppppppss', 'ppppppss', 'ppppppss', 'ppppppss', 'ppppppss', 'ppppppss', 'ppppppss', 'ppppppss'],
  },
  blink: ['pppppppp', 'pppqpppp', 'ppqpppqp', 'pssssssp', 'pqssssqp', 'pssssssp', 'pssmmssp', 'ppsssspp'],
}

const COOL: Skin = {
  id: 'cool',
  name: '炫酷男孩',
  price: 1000,
  colors: { g: '#2c2f36', w: '#8a95a5', u: '#4a4d55', s: '#e2b08e', t: '#d09c7a', o: '#15171a', z: '#5a6470', m: '#a8665a' },
  faces: {
    front: ['gwgggwgg', 'gggwgggg', 'gggggsss', 'ssssssss', 'sozoozos', 'ssssssss', 'ssssmmss', 'tsssssst'],
    back: ['gwgggwgg', 'gggggggg', 'gggggggg', 'uuuuuuuu', 'uuuuuuuu', 'uuuuuuuu', 'tttttttt', 'tttttttt'],
    left: ['gwgggggg', 'gggggggg', 'gggggsss', 'uuusssss', 'uuuooooo', 'uuusssss', 'tttsssss', 'tttttttt'],
    right: ['ggggggwg', 'gggggggg', 'sssggggg', 'sssssuuu', 'ooooouuu', 'sssssuuu', 'sssssttt', 'tttttttt'],
    top: ['gwgggwgg', 'ggwgggwg', 'gggwgggw', 'wgggwggg', 'gwgggwgg', 'ggwgggwg', 'gggwgggw', 'wgggwggg'],
    bottom: ['tttttttt', 'tttttttt', 'tttttttt', 'tttttttt', 'tttttttt', 'tttttttt', 'tttttttt', 'tttttttt'],
  },
  blink: ['gwgggwgg', 'gggwgggg', 'gggggsss', 'ssssssss', 'sozoozos', 'ssssssss', 'ssssmmss', 'tsssssst'],
}

const HORIZON: Skin = {
  id: 'horizon',
  name: '事件视界',
  price: 10000,
  colors: { v: '#000000' },
  isVoid: true,
  faces: {
    front: ['vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv'],
    back: ['vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv'],
    left: ['vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv'],
    right: ['vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv'],
    top: ['vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv'],
    bottom: ['vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv'],
  },
  blink: ['vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv', 'vvvvvvvv'],
}

export const SKINS: Skin[] = [PASSERBY, GIRL, CUTE, PINK, COOL, GOLDEN, HORIZON]

export const DEFAULT_SKIN = PASSERBY

/** The skin by its id; the default one if there is none. */
export const skinById = (id: string | null | undefined) => SKINS.find((s) => s.id === id) ?? DEFAULT_SKIN

/** Its name in the shop (worker/shop.ts). */
export const itemOf = (skin: Skin) => `anycube/${skin.id}`

