// Buying, on the server: at any shelf or counter of a shop (rooms/shops.ts).

import { addTo, isGear, newStack, roomFor } from './gear'
import type { Act } from './roomActs'
import { BUY_MAX, leftAt, priceAt, shopOf, soldNow, type ShopShows, type Sold } from './shops'

/** Bought all at once or not at all: there, paid for, and with room for all of it. Told what is on the shelves either way. */
export const shopAct: Act = (p, { kind, n }, host) => {
  const shop = shopOf(host.place.id)
  if (!shop) return
  const sold = soldNow(host.state.sold as Sold | undefined, host.now)
  const show = (bought?: ShopShows['bought']) => host.say({ t: 'shows', does: 'shop', what: { shop: shop.id, sold, bought } satisfies ShopShows })
  if (kind === undefined) return show()
  if (!isGear(kind) || !Number.isInteger(n) || (n as number) < 1 || (n as number) > BUY_MAX) return
  const many = n as number
  const cost = priceAt(shop.kind, kind) * many
  if (leftAt(shop, kind, sold) < many) host.no('库存不足')
  else if (p.coins < cost) host.no('金币不足')
  else if (roomFor(p.pack, kind) < many) host.no('背包空间不足')
  else {
    p.coins -= cost
    sold.n[kind] = (sold.n[kind] ?? 0) + many
    host.state.sold = sold
    for (let i = 0; i < many; i++) addTo(p.pack, newStack(kind, host.now))
    host.stateNew()
    host.packNew()
    host.ownNew()
    return show({ kind, n: many })
  }
  show()
}
