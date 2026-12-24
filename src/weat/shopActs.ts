// Buying and selling, on the server: at any shelf or counter of a shop (rooms/shops.ts).

import type { Player } from './game'
import { addTo, gearOf, gunAt, isGear, newStack, NO_SLOT, roomFor } from './gear'
import type { Act, ActHost } from './roomActs'
import { boxOf, BUY_MAX, cashLeft, leftAt, offerFor, priceAt, qualityOf, type SaleAsk, type Shop, shopOf, type ShopShows, type Sold, soldNow } from './shops'

/** Some of a stack of theirs for the shop's coins; whether it was. */
function sell(p: Player, shop: Shop, sold: Sold, { sells, kind, n }: SaleAsk, host: ActHost): boolean {
  const s = Number.isInteger(sells) ? p.pack[sells] : null
  if (s?.kind !== kind || !Number.isInteger(n) || n < 1 || n > s.n) return false
  const coins = offerFor(shop.kind, s, n, host.now)
  if (!coins) return false
  if (coins > cashLeft(shop, sold)) return host.no('weat.no.shopCoins'), false
  sold.paid = (sold.paid ?? 0) + coins
  host.state.sold = sold
  p.pack[sells] = n < s.n ? { ...s, n: s.n - n } : null
  // (The rounds in a gun are theirs yet: where it was there is room for them.)
  const gear = gearOf(kind)
  if (gear.is === 'gun' && s.loaded) addTo(p.pack, newStack(gear.ammo, host.now, s.loaded))
  host.stateNew()
  host.packNew()
  host.earn(coins)
  return true
}

/** Bought all at once or not at all: there, paid for, and with room for all of it. Told what is on the shelves either way. */
export const shopAct: Act = (p, { kind, n, q = 0, sells }, host) => {
  const shop = shopOf(host.place.id)
  if (!shop) return
  const sold = soldNow(host.state.sold as Sold | undefined, host.now)
  const show = (done?: Pick<ShopShows, 'bought' | 'isSale'>) => host.show({ shop: shop.id, sold, ...done } satisfies ShopShows)
  if (kind === undefined) return show()
  if (sells !== undefined) return show(sell(p, shop, sold, { sells, kind, n } as SaleAsk, host) ? { isSale: true } : undefined)
  if (!isGear(kind) || !Number.isInteger(n) || (n as number) < 1 || (n as number) > BUY_MAX) return
  const many = n as number
  const quality = qualityOf(shop, kind, sold.truck)
  const cost = priceAt(shop.kind, kind, quality) * many
  // (Seen before a truck came, and asked for after.)
  if (q !== quality) host.no('weat.no.goodsNew')
  else if (leftAt(shop, kind, sold) < many) host.no('weat.no.stock')
  else if (p.coins < cost) host.no('weat.no.coins')
  else if (roomFor(p.pack, kind, quality) < many * boxOf(kind)) host.no('weat.no.packRoom')
  else {
    p.coins -= cost
    sold.n[kind] = (sold.n[kind] ?? 0) + many
    host.state.sold = sold
    const wasArmed = !!gunAt(p.pack, p.hand)
    for (let i = 0; i < many; i++) addTo(p.pack, newStack(kind, host.now, boxOf(kind), quality))
    // (A gun bought goes into the pack, not into an empty hand.)
    if (!wasArmed && gunAt(p.pack, p.hand)) p.hand = NO_SLOT
    host.stateNew()
    host.packNew()
    host.ownNew()
    return show({ bought: { kind, n: many } })
  }
  show()
}
