import { Fragment, type ReactNode, useMemo, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { Minus, Plus, Search } from 'lucide-react'
import * as z from 'zod'

import { sendAdmin, unlessAsked } from '@/components/AuditReason'
import { PageTurner, usePages } from '@/components/Pages'
import { DraftActions, useDraft, useLive, WithDraft, type AdminShop } from '@/components/WeatAdminDraft'
import { Changed, Money, Part, Tells, useNow, ValueButton } from '@/components/WeatAdminParts'
import { useGearPicture } from '@/components/useGearPicture'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EVERYWHERE, sellsOf } from '@/weat/economy'
import { GEAR_KINDS, type GearKind } from '@/weat/gear'
import { FOLLOWED } from '@/weat/market'
import { gearGrouped, gearListed, gearName, kindName, named, placeName } from '@/weat/say'
import { askedFor, boxOf, leftAt, priceAt, type Shelf, SHELVES, shelfOf, type Shop, SHOPS, STOCK_MOST, usualPriceAt, worthOf } from '@/weat/shops'
import { dateAt } from '@/weat/sun'

// The things there are to buy, on Weat's admin page (WeatAdmin.tsx): in one shop, what it sells, for how much, and how much of
// it there is; and what each costs everywhere. A list to look through, each number in it changed beside it.

const goodName = (kind: GearKind) => gearName(kind) + (boxOf(kind) > 1 ? ` ×${boxOf(kind)}` : '')
export function GearPicture({ kind, className }: { kind: GearKind; className?: string }) {
  const picture = useGearPicture(kind)
  return picture && <img src={picture} alt="" draggable={false} className={className} />
}
export const Good = ({ kind, note }: { kind: GearKind; note?: ReactNode }) => (
  <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted sm:size-9"><GearPicture kind={kind} className="size-7 sm:size-8" /></span>
    <span className="flex min-w-0 flex-col whitespace-normal">
      <span className="leading-5 break-words max-sm:wrap-anywhere">{goodName(kind)}</span>
      {note}
    </span>
  </div>
)

/** Things in a table (`kinds`, a page of `all`, listed as say.ts has it), under the names of their groups, if there are several in all. `span`: how many columns it has. */
export function GroupedRows({ kinds, all, span, children }: { kinds: readonly GearKind[]; all: readonly GearKind[]; span: number; children: (kind: GearKind) => ReactNode }) {
  const isOne = gearGrouped(all).length < 2
  return gearGrouped(kinds).map(({ name, kinds: own }) => (
    <Fragment key={name}>
      {!isOne && (
        <TableRow className="hover:bg-transparent">
          <TableHead scope="colgroup" colSpan={span} className="h-11 pb-2 pl-0! align-bottom text-xs text-muted-foreground">
            {name}
          </TableHead>
        </TableRow>
      )}
      {own.map(children)}
    </Fragment>
  ))
}

/** For a switch at a table's end: what of it may be touched ends with the table, which would else scroll sideways. */
export const SWITCH_AT_END = 'after:right-0'
/** What is asked for a thing, under its base price: on a phone, where it has no column of its own. */
const AskedBelow = ({ n }: { n: number }) => (
  <span className="mt-1 flex items-center justify-end gap-1 text-xs text-muted-foreground md:hidden">
    售价 <Money n={n} />
  </span>
)

const GOODS_PAGE = 20
type Show = 'sold' | 'unsold' | 'all'
/** Which of the things are listed: by a name, a shelf, and whether they are sold. */
function useGoods(list: string, isSold: (kind: GearKind) => boolean, first: Show) {
  const [words, setWords] = useState('')
  const [shelf, setShelf] = useState<Shelf | 'all'>('all')
  const [show, setShow] = useState<Show>(first)
  const typed = words.trim().toLowerCase()
  const goods = gearListed(GEAR_KINDS).filter((k) => (shelf === 'all' || shelfOf(k) === shelf) && (show === 'all' || isSold(k) === (show === 'sold')) && (!typed || goodName(k).toLowerCase().includes(typed)))
  const shelves = [{ value: 'all', label: '全部类别' }, ...SHELVES.map((s) => ({ value: s, label: kindName(s) }))]
  const shows = [
    { value: 'sold', label: '在售' },
    { value: 'unsold', label: '未售' },
    { value: 'all', label: '全部商品' },
  ]
  const filters = (
    <div className="flex flex-wrap gap-2">
      <InputGroup className="min-w-40 flex-1 max-sm:basis-full">
        <InputGroupInput type="search" aria-label="搜索商品" placeholder="搜索商品" autoComplete="off" value={words} onChange={(e) => setWords(e.target.value)} />
        <InputGroupAddon>
          <Search />
        </InputGroupAddon>
      </InputGroup>
      <Select items={shelves} value={shelf} onValueChange={(v) => v && setShelf(v as Shelf | 'all')}>
        <SelectTrigger aria-label="类别" className="max-sm:flex-1">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="shadcn">
          {shelves.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select items={shows} value={show} onValueChange={(v) => v && setShow(v as Show)}>
        <SelectTrigger aria-label="销售状态" className="max-sm:flex-1">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="shadcn">
          {shows.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
  return { ...usePages(list, goods, GOODS_PAGE, [typed, shelf, show].join('/')), all: goods, filters }
}
const NONE = <p className="py-6 text-center text-sm text-muted-foreground">无符合条件的商品</p>

/** A price is changed by so much at a press. */
const STEPS = [-0.1, 0.1]
/** (In whole coins, but for what costs only a few.) */
const stepped = (price: number, by: number) => Math.max(0.01, +(price * (1 + by)).toFixed(price < 10 ? 2 : 0))
function PriceSteps({ place, kind }: { place: string; kind: GearKind }) {
  const { at, set } = useDraft()
  const price = at(place, kind)
  return (
    price !== null && (
      <div className="grid grid-cols-2 gap-2">
        {STEPS.map((by) => (
          <Button key={by} variant="secondary" size="sm" onClick={() => set(place, kind, stepped(price, by))}>
            {by < 0 ? '−' : '+'}
            {Math.abs(by * 100)}%
          </Button>
        ))}
      </div>
    )
  )
}

/** What one shop sells. */
export function ShopGoods({ shop, live }: { shop: Shop; live: AdminShop }) {
  const { at, was, set, editOf } = useDraft()
  const now = useNow()
  // (One taken off the list stays in sight until that is kept.)
  const isSold = (k: GearKind) => at(shop.id, sellsOf(k)) === 1 || was(shop.id, sellsOf(k)) === 1
  const goods = useGoods('stock', isSold, 'sold')
  const sold = live.books[dateAt(now)]?.sold ?? {}
  return (
    <Part name="商品">
      {goods.filters}
      {goods.total ? (
        <Table className="max-sm:[&_:is(td,th)]:px-1">
          <TableHeader>
            <TableRow>
              <TableHead className="pl-0!">名称</TableHead>
              <TableHead className="text-right">基准价</TableHead>
              <TableHead className="text-right max-md:hidden">售价</TableHead>
              <TableHead className="text-right">库存</TableHead>
              <TableHead className="text-right max-md:hidden">今日售出</TableHead>
              <TableHead className="pr-0! text-right">上架</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <GroupedRows kinds={goods.rows} all={goods.all} span={6}>
              {(k) => {
                const isOn = at(shop.id, sellsOf(k)) === 1
                const own = at(shop.id, k)
                const usual = usualPriceAt(shop, k)
                return (
                  <TableRow key={k}>
                    <TableCell className="w-full pl-0!">
                      <Good kind={k} note={<span className="text-xs text-muted-foreground tabular-nums md:hidden">今日售出 {sold[k] ?? 0}</span>} />
                    </TableCell>
                    <TableCell className="text-right">
                      <ValueButton place={shop.id} item={k} name={gearName(k)} steps={<PriceSteps place={shop.id} kind={k} />} shown={usual ? <Money n={usual} className="font-normal text-muted-foreground" /> : undefined} tells={isOn && <Tells name="售价">{<Money n={priceAt(shop, k)} />}</Tells>}>
                        <label className="flex items-center justify-between gap-3">
                          使用通用基准价
                          <Switch checked={own === null} disabled={!usual && own === null} onCheckedChange={(isUsual) => set(shop.id, k, isUsual ? null : (was(shop.id, k) ?? Math.max(0.01, +usual.toFixed(2))))} />
                        </label>
                      </ValueButton>
                      {isOn && <AskedBelow n={priceAt(shop, k)} />}
                    </TableCell>
                    <TableCell className="text-right max-md:hidden">{isOn && <Money n={priceAt(shop, k)} className="align-middle" />}</TableCell>
                    <TableCell className="text-right">{was(shop.id, sellsOf(k)) === 1 ? <StockButton shop={shop.id} kind={k} n={leftAt(live.stock, k)} /> : <span className="px-3 text-muted-foreground">0</span>}</TableCell>
                    <TableCell className="text-right tabular-nums max-md:hidden">{sold[k] ?? 0}</TableCell>
                    <TableCell className="pr-0! text-right">
                      <span className="inline-flex items-center gap-2">
                        <Changed edit={editOf(shop.id, sellsOf(k))} />
                        <Switch className={SWITCH_AT_END} aria-label={`上架${gearName(k)}`} checked={isOn} onCheckedChange={(to) => set(shop.id, sellsOf(k), to ? 1 : 0)} />
                      </span>
                    </TableCell>
                  </TableRow>
                )
              }}
            </GroupedRows>
          </TableBody>
        </Table>
      ) : (
        NONE
      )}
      <PageTurner of={goods} />
    </Part>
  )
}

/** How many of a thing a shop has, set at once in the world. */
function StockButton({ shop, kind, n }: { shop: string; kind: GearKind; n: number }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Popover open={isOpen} onOpenChange={unlessAsked(setIsOpen)}>
      <PopoverTrigger render={<Button variant="outline" size="sm" className="tabular-nums max-sm:px-2 sm:min-w-14" aria-label={`${gearName(kind)}库存：修改`} />}>{n || <span className="text-destructive">售罄</span>}</PopoverTrigger>
      <PopoverContent align="end" className="shadcn w-64">
        <PopoverTitle>{gearName(kind)}库存</PopoverTitle>
        <StockForm {...{ shop, kind, n }} onDone={() => setIsOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}
const STOCK_SCHEMA = z.object({ n: z.string().trim().regex(/^\d+$/, '请输入整数').refine((v) => +v <= STOCK_MOST, `范围为 0 至 ${STOCK_MOST}`) })
function StockForm({ shop, kind, n, onDone }: { shop: string; kind: GearKind; n: number; onDone: () => void }) {
  const { reload } = useLive()
  const [hasFailed, setHasFailed] = useState(false)
  const form = useForm({
    defaultValues: { n: `${n}` },
    validators: { onChange: STOCK_SCHEMA },
    onSubmit: async ({ value }) => {
      setHasFailed(false)
      const res = await sendAdmin(`/api/weat/shops/${shop}/stock`, { kind, n: +value.n })
      if (res === undefined) return
      if (!res?.ok) return setHasFailed(true)
      await reload()
      onDone()
    },
  })
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field name="n">
        {(field) => {
          const isInvalid = !field.state.meta.isValid
          const step = (by: number) => field.handleChange(`${Math.min(STOCK_MOST, Math.max(0, (+field.state.value || 0) + by))}`)
          return (
            <Field data-invalid={isInvalid} className="gap-1.5">
              <FieldLabel htmlFor={`stock-${kind}`} className="sr-only">
                库存
              </FieldLabel>
              <InputGroup>
                <InputGroupAddon>
                  <InputGroupButton size="icon-xs" aria-label="减少" onClick={() => step(-1)}>
                    <Minus />
                  </InputGroupButton>
                </InputGroupAddon>
                <InputGroupInput id={`stock-${kind}`} name={field.name} inputMode="numeric" autoComplete="off" className="text-center" aria-invalid={isInvalid} value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton size="icon-xs" aria-label="增加" onClick={() => step(1)}>
                    <Plus />
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              {isInvalid && <FieldError errors={field.state.meta.errors} />}
            </Field>
          )
        }}
      </form.Field>
      {hasFailed && <FieldError>保存失败</FieldError>}
      <form.Subscribe selector={(s) => s.isSubmitting || s.isDefaultValue || !s.canSubmit}>
        {(isIdle) => (
          <Button type="submit" disabled={isIdle}>
            保存
          </Button>
        )}
      </form.Subscribe>
    </form>
  )
}

/** What everything costs, wherever a shop has no price of its own. */
export const WeatAdminGoods = () => <WithDraft>{() => <AllGoods />}</WithDraft>
function AllGoods() {
  const { at, isHeld } = useDraft()
  const sellers = useMemo(() => {
    const shops = named(SHOPS, (s) => placeName(s.id))
    return Object.fromEntries(GEAR_KINDS.map((k) => [k, shops.filter((s) => at(s.id, sellsOf(k)) === 1)])) as unknown as Record<GearKind, Shop[]>
  }, [at])
  const goods = useGoods('goods', (k) => sellers[k].length > 0, 'all')
  return (
    <>
      <DraftActions />
      <Part name="商品通用基准价">
        {goods.filters}
        {goods.total ? (
          <Table className="max-sm:[&_:is(td,th)]:px-1">
            <TableHeader>
              <TableRow>
                <TableHead className="pl-0!">名称</TableHead>
                <TableHead className="max-md:hidden">在售商家</TableHead>
                <TableHead className="text-right max-md:pr-0!">基准价</TableHead>
                <TableHead className="pr-0! text-right max-md:hidden">售价</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <GroupedRows kinds={goods.rows} all={goods.all} span={4}>
                {(k) => (
                  <TableRow key={k}>
                    <TableCell className="w-full pl-0!">
                      <Good
                        kind={k}
                        note={
                          <>
                            <span className="text-xs text-muted-foreground md:hidden">
                              {sellers[k].map((s) => placeName(s.id)).join('、') || '未售'}
                            </span>
                            {FOLLOWED[k] && !isHeld(EVERYWHERE, k) && <Badge variant="secondary">跟随实际物价</Badge>}
                          </>
                        }
                      />
                    </TableCell>
                    <TableCell className="max-md:hidden">
                      <div className="max-lg:w-56 max-lg:whitespace-normal">{sellers[k].length ? sellers[k].map((s) => placeName(s.id)).join('、') : <span className="text-muted-foreground">未售</span>}</div>
                    </TableCell>
                    <TableCell className="text-right max-md:pr-0!">
                      <ValueButton
                        place={EVERYWHERE}
                        item={k}
                        name={gearName(k)}
                        steps={<PriceSteps place={EVERYWHERE} kind={k} />}
                        tells={sellers[k].map((s) => (
                          <Tells key={s.id} name={placeName(s.id)}>
                            <Money n={priceAt(s, k)} />
                          </Tells>
                        ))}
                      />
                      {worthOf(k) > 0 && <AskedBelow n={askedFor(worthOf(k) * boxOf(k))} />}
                    </TableCell>
                    <TableCell className="pr-0! text-right max-md:hidden">{worthOf(k) > 0 && <Money n={askedFor(worthOf(k) * boxOf(k))} className="align-middle" />}</TableCell>
                  </TableRow>
                )}
              </GroupedRows>
            </TableBody>
          </Table>
        ) : (
          NONE
        )}
        <PageTurner of={goods} />
      </Part>
    </>
  )
}
