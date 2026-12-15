// 选择你的 Cubico: who plays anycube, one free and the others bought with the account's chips (worker/shop.ts).
// Players never read the word for it (a skin, skins.ts): only Cubico and each one's name.

import { useEffect, useState } from 'react'

import { ACCENT } from '@/components/accent'
import { buy, loadOwned, useAccount } from '@/components/account'
import { GlassButton } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { chooseSkin, chosenSkin } from '@/puzzles/anycube/chosen'
import { DEFAULT_SKIN, SKINS, type Skin, itemOf } from '@/puzzles/anycube/skins'

/** A Cubico's face, small: its front's pixels. */
function Face({ skin }: { skin: Skin }) {
  return (
    <div className="grid size-8 shrink-0 grid-cols-8 overflow-hidden rounded-md" aria-hidden>
      {skin.faces.front.flatMap((row, y) => [...row].map((c, x) => <div key={`${x}-${y}`} style={{ background: skin.colors[c] }} />))}
    </div>
  )
}

/**
 * The picker (`open`), and the one chosen kept the player's: a bought one chosen in this browser goes back to the
 * free one once the account is known not to have it. `onChoose`: the one who plays now.
 */
export default function AnycubeCubico({ open, onClose, onChoose }: { open: boolean; onClose: () => void; onChoose: (skin: Skin) => void }) {
  const { user } = useAccount()
  const [owned, setOwned] = useState<string[] | null>(null)
  const [chosen, setChosen] = useState(chosenSkin)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const has = (skin: Skin) => skin.price === 0 || !!owned?.includes(itemOf(skin))

  useEffect(() => {
    if (user === undefined) return
    let live = true
    void loadOwned().then((o) => live && setOwned(o))
    return () => {
      live = false
    }
  }, [user?.id])
  useEffect(() => {
    if (owned && !has(chosen)) choose(DEFAULT_SKIN)
  }, [owned])
  useEffect(() => {
    if (!open) setConfirming(null)
  }, [open])

  function choose(skin: Skin) {
    chooseSkin(skin)
    setChosen(skin)
    onChoose(skin)
  }

  async function purchase(skin: Skin) {
    setBusy(true)
    const r = await buy(itemOf(skin))
    setBusy(false)
    setConfirming(null)
    if (typeof r === 'object') {
      setOwned(r.owned)
      choose(skin)
    } else setOwned(await loadOwned())
  }

  return (
    <GlassDialog open={open} onOpenChange={(on) => !on && !busy && onClose()}>
      <GlassDialogContent className="w-[min(92vw,380px)]">
        <GlassDialogTitle>选择你的 Cubico</GlassDialogTitle>
        {user && <GlassDialogDescription className="tabular-nums">{`筹码 ${user.chips.toLocaleString('zh-CN')}`}</GlassDialogDescription>}
        <div className="-mx-1 flex max-h-[min(56vh,340px)] flex-col gap-2 overflow-x-hidden overflow-y-auto px-1 py-1 landscape-phone:max-h-[48vh]">
          {SKINS.map((skin) => (
            <div key={skin.id} className="flex h-12 items-center gap-3">
              <Face skin={skin} />
              <span className="text-[15px] font-semibold">{skin.name}</span>
              <span className="ml-auto">
                {skin.id === chosen.id ? (
                  <GlassButton size="md" disabled>
                    使用中
                  </GlassButton>
                ) : has(skin) ? (
                  <GlassButton size="md" onClick={() => choose(skin)}>
                    选择
                  </GlassButton>
                ) : confirming === skin.id ? (
                  <GlassButton size="md" material="tinted" className={ACCENT} disabled={busy} onClick={() => void purchase(skin)}>
                    确认购买
                  </GlassButton>
                ) : (
                  <GlassButton size="md" className="tabular-nums" disabled={!user || user.chips < skin.price || owned === null} onClick={() => setConfirming(skin.id)}>
                    {`${skin.price.toLocaleString('zh-CN')} 筹码`}
                  </GlassButton>
                )}
              </span>
            </div>
          ))}
        </div>
        <GlassDialogFooter>
          <GlassDialogClose disabled={busy}>完成</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
