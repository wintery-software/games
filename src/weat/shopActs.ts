// Buying and selling, on the server: at any shelf or counter of a shop (rooms/shops.ts).

import type { Player } from './game'
import { addTo, gearOf, gunAt, isGear, type GearKind, newStack, NO_SLOT, roomFor } from './gear'
import type { Act, ActHost } from './roomActs'
import { booked, type Books } from './shopBooks'
import { boxOf, BUY_MAX, leftAt, offerFor, priceAt, type SaleAsk, type Shop, shopOf, type ShopShows, type Stock, stockNow } from './shops'

/** (`coins`: over 0 they paid the shop.) */
const book = (host: ActHost, kind: GearKind, n: number, coins: number) => void (host.state.books = booked(host.state.books as Books | undefined, host.now, kind, n, coins))

/** Some of a stack of theirs for the shop's coins; whether it was. */
function sell(p: Player, shop: Shop, stock: Stock, { sells, kind, n }: SaleAsk, host: ActHost): boolean {
  const s = Number.isInteger(sells) ? p.pack[sells] : null
  if (s?.kind !== kind || !Number.isInteger(n) || n < 1 || n > s.n) return false
  const coins = offerFor(shop, s, n, host.now)
  if (!coins) return false
  if (coins > stock.cash) return host.no('weat.no.shopCoins'), false
  stock.cash -= coins
  book(host, kind, n, -coins)
  p.pack[sells] = n < s.n ? { ...s, n: s.n - n } : null
  // (The rounds in a gun are theirs yet: where it was there is room for them.)
  const gear = gearOf(kind)
  if (gear.is === 'gun' && s.loaded) addTo(p.pack, newStack(gear.ammo, host.now, s.loaded))
  host.stateNew()
  host.packNew()
  host.earn(coins, { why: 'sale', kind, n, place: shop.id })
  return true
}

/** Bought all at once or not at all: there, paid for, and with room for all of it. Told what is on the shelves either way. */
export const shopAct: Act = (p, { kind, n, q = 0, price, sells }, host) => {
  const shop = shopOf(host.place.id)
  if (!shop) return
  const stock = stockNow(shop, host.state.stock as Stock | undefined, host.now)
  // (What a truck brought is kept as it is first seen.)
  if (host.state.stock !== stock) {
    Object.assign(host.state, { stock, sold: undefined })
    host.stateNew()
  }
  const show = (done?: Pick<ShopShows, 'bought' | 'isSale'>) => host.show({ shop: shop.id, stock, ...done } satisfies ShopShows)
  if (kind === undefined) return show()
  if (sells !== undefined) return show(sell(p, shop, stock, { sells, kind, n } as SaleAsk, host) ? { isSale: true } : undefined)
  if (!isGear(kind) || !Number.isInteger(n) || (n as number) < 1 || (n as number) > BUY_MAX) return
  const many = n as number
  const quality = stock.goods[kind]?.q ?? 0
  const each = priceAt(shop, kind, quality)
  const cost = each * many
  if (!each) return
  // (Seen before a truck came, or before it cost another price, and asked for after.)
  if (q !== quality) host.no('weat.no.goodsNew')
  else if (price !== each) host.no('weat.no.priceNew')
  else if (leftAt(stock, kind) < many) host.no('weat.no.stock')
  else if (p.coins < cost) host.no('weat.no.coins')
  else if (roomFor(p.pack, kind, quality) < many * boxOf(kind)) host.no('weat.no.packRoom')
  else {
    p.coins -= cost
    host.spent(cost, { why: 'purchase', kind, n: many * boxOf(kind), place: shop.id })
    stock.goods[kind]!.n -= many
    book(host, kind, many * boxOf(kind), cost)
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
