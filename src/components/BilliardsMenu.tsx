import ConsoleMenu, { type Entry } from '@/components/ConsoleMenu'

// The pool room: its games, each with its own scene behind it. (Nine-ball and snooker go here.)

const FELT = 'bg-[radial-gradient(120%_100%_at_50%_25%,#1b7347,#0a3a22)]'

const GAMES: Entry[] = [
  {
    id: 'eight-ball',
    name: '中式八球',
    art: 'eight-ball',
    tile: FELT,
    scene: 'pool',
    start: { label: '在线对战', href: '/billiards/eight-ball/?vs=online' },
    activities: [
      { href: '/billiards/eight-ball/?vs=ai', title: '人机对战', art: 'eight-ball' },
      { href: '/billiards/eight-ball/?vs=duo', title: '双人对战', art: 'duo' },
    ],
  },
]

export default function BilliardsMenu() {
  return <ConsoleMenu entries={GAMES} back="/" />
}
