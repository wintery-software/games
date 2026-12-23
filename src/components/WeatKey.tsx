import { cn } from 'cn'

import { KEY } from '@/weat/style'

/** A key, or a button of the mouse, in a line of text. */
export const Key = ({ children }: { children: string }) => <kbd className={cn(KEY, 'mx-0.5 inline-block min-w-5 text-center text-[13px] leading-5')}>{children}</kbd>

/** A text in which each key is written in square brackets: `按 [M] 打开地图`. */
export const Keyed = ({ text }: { text: string }) => text.split(/\[([^\]]+)\]/).map((part, i) => (i % 2 ? <Key key={i}>{part}</Key> : part))
