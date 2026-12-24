import { useEffect, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { Pencil } from 'lucide-react'
import * as z from 'zod'

import { unlessAsked } from '@/components/AuditReason'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Backs, Changed } from '@/components/WeatAdminParts'
import { type Kept, TroubleNote, useKeeping } from '@/components/WeatAdminSection'
import { localeNow } from '@/i18n'
import { inGroups } from '@/shared/nameOrder'
import { CAR_NAME_DEFAULTS, CAR_NAME_MOST, CAR_NAME_PARTS, type CarName, type CarNameEdits, carNameEditsOf, nameOfKind, realCar } from '@/weat/carNames'
import { CAR_KINDS, type CarKind, isTallCar, KIND_OF } from '@/weat/cars'

// What the cars are called (weat/carNames.ts), on Weat's admin page (WeatAdmin.tsx): each as it is drawn, its name, and
// the real one it is drawn after. A name is changed in a popover beside it, and is so in the game at once.

const PART_NAMES: Record<keyof CarName, string> = { brand: '品牌', model: '型号' }
const partField = z.string().trim().min(1, '不能为空').max(CAR_NAME_MOST, `不超过 ${CAR_NAME_MOST} 个字符`)
const NAME_SCHEMA = z.object({ brand: partField, model: partField })
const GROUPS = ['轿车', 'SUV'] as const
const groupOf = (kind: CarKind) => (isTallCar(KIND_OF.indexOf(kind)) ? 'SUV' : '轿车')
const toldOf = ({ brand, model }: CarName) => `${brand} ${model}`

let taken: Promise<ReadonlyMap<CarKind, string>> | null = null
/** Pictures of them all, once they are taken. */
function useCarPictures() {
  const [pictures, setPictures] = useState<ReadonlyMap<CarKind, string>>(new Map())
  useEffect(() => {
    taken ??= import('@/weat/pictures').then(async ({ carPictures }) => new Map((await carPictures(CAR_KINDS)).map((picture, i) => [CAR_KINDS[i], picture])))
    // (Without them the names are there all the same.)
    taken.then(setPictures, () => (taken = null))
  }, [])
  return pictures
}

export function WeatAdminCars({ kept, onStale }: { kept: Kept<CarNameEdits>; onStale: () => void }) {
  const [edits, setEdits] = useState(kept.value ?? {})
  const { keep, trouble } = useKeeping('cars', kept.version)
  const pictures = useCarPictures()
  const save = async (kind: CarKind, name: CarName) => {
    const next = carNameEditsOf({ ...edits, [kind]: name })!
    const isKept = await keep(next)
    if (isKept) setEdits(next)
    return isKept
  }
  return (
    <div className="flex flex-col gap-4">
      <TroubleNote {...{ trouble, onStale }} />
      {inGroups(CAR_KINDS, groupOf, GROUPS, (kind) => toldOf(nameOfKind(kind, edits)), localeNow()).map(({ group, all }) => (
        <section key={group} aria-label={group} className="flex flex-col gap-3">
          <h2 className="font-medium">{group}</h2>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4 xl:grid-cols-4">
            {all.map((kind) => (
              <li key={kind}>
                <Card size="sm" className="h-full gap-1 px-3">
                  <span className="flex aspect-[3/2] items-center justify-center rounded-xl bg-muted-foreground/40">{pictures.has(kind) && <img src={pictures.get(kind)} alt="" draggable={false} className="size-full object-contain" />}</span>
                  <NameButton {...{ kind, name: nameOfKind(kind, edits), isEdited: !!edits[kind] }} onSave={(name) => save(kind, name)} />
                  <span className="text-sm text-muted-foreground">对应 {realCar(kind)}</span>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

type OfOne = { kind: CarKind; name: CarName; onSave: (name: CarName) => Promise<boolean> }
function NameButton({ isEdited, ...one }: OfOne & { isEdited: boolean }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Popover open={isOpen} onOpenChange={unlessAsked(setIsOpen)}>
      <PopoverTrigger render={<Button variant="ghost" className="-mx-2 mt-1 h-auto min-h-9 justify-between gap-2 px-2 py-1 text-left font-medium whitespace-normal" aria-label={`${toldOf(one.name)}：修改名称`} />}>
        <span className="flex min-w-0 items-center gap-2">
          {toldOf(one.name)}
          <Changed edit={isEdited ? 'edited' : null} />
        </span>
        <Pencil className="text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="shadcn">
        <PopoverTitle>{realCar(one.kind)}</PopoverTitle>
        <NameForm {...one} onDone={() => setIsOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}
function NameForm({ kind, name, onSave, onDone }: OfOne & { onDone: () => void }) {
  const preset = CAR_NAME_DEFAULTS[kind]
  const form = useForm({
    defaultValues: name,
    validators: { onChange: NAME_SCHEMA },
    onSubmit: async ({ value }) => {
      if (await onSave({ brand: value.brand.trim(), model: value.model.trim() })) onDone()
    },
  })
  const set = (to: CarName) => CAR_NAME_PARTS.forEach((part) => form.setFieldValue(part, to[part]))
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <FieldGroup className="gap-4">
        {CAR_NAME_PARTS.map((part) => (
          <form.Field key={part} name={part}>
            {(field) => (
              <Field data-invalid={!field.state.meta.isValid} className="gap-1.5">
                <FieldLabel htmlFor={`car-${part}`}>{PART_NAMES[part]}</FieldLabel>
                <Input id={`car-${part}`} name={field.name} autoComplete="off" aria-invalid={!field.state.meta.isValid} value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} />
                {!field.state.meta.isValid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            )}
          </form.Field>
        ))}
      </FieldGroup>
      <form.Subscribe selector={(s) => toldOf(s.values)}>
        {(now) => <Backs was={now === toldOf(name) || toldOf(name) === toldOf(preset) ? null : ''} preset={now === toldOf(preset) ? null : ''} onUndo={() => set(name)} onRestore={() => set(preset)} />}
      </form.Subscribe>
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
