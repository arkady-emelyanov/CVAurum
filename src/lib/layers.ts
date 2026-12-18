/**
 * Layered CVs.
 *
 * There are two layers. The BASE story is an ordinary document holding the
 * whole history: every role, project and skill. A TUNED CV is a document with
 * a `baseId`, and what it says of its own is only its `layer`: the fields it
 * words differently, the entries it leaves out, the ones it adds and, when it
 * has one, an order of its own. Everything else is read from the base each
 * time the CV is opened, so a correction to the base reaches every CV that
 * did not say something else.
 *
 * Nothing that edits, draws or exports a CV knows about this. They work on
 * the composed `content`, and the layer is worked out from it afterwards
 * (`diffContent`), so an edit made anywhere - a panel field, a word typed on
 * the page, an undo - is an override without having to say so.
 *
 * The two functions are inverses: composing a base with the diff taken
 * against it gives the same content back (layers.test.ts).
 */
import type { ResumeContent, ResumeDocument } from '@/types/document'
import type { ContentLayer, FieldPatch, ListLayer } from '@/types/layer'
import { uid } from '@/lib/utils'

type AnyItem = Record<string, unknown> & { id?: string }

/** The content's plain lists, in the order a reader meets them. */
export const LIST_KEYS = [
  'work',
  'projects',
  'skills',
  'education',
  'certificates',
  'awards',
  'publications',
  'volunteer',
  'languages',
  'interests',
  'references',
] as const

/** The key of the personal details, which are fields and not a list. */
export const BASICS = 'basics'
/** The list of custom sections itself; each one's entries sit in a list of
 *  their own, under the section key the rest of the app uses. */
const CUSTOM = 'custom'
const customListKey = (id: string) => `custom-${id}`

/** The colours a tuned CV can wear in the app, so two are told apart at a
 *  glance. They mark the CV here only and never print. */
export const TUNE_COLORS = [
  '#2563eb',
  '#0d9488',
  '#c2410c',
  '#7c3aed',
  '#be185d',
  '#4d7c0f',
  '#0369a1',
  '#a16207',
] as const

/* ------------------------------------------------------------------ values */

/** Same value? A key holding undefined is the same as no key at all: the
 *  schema writes both, depending on whether a field was ever touched. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => sameValue(v, b[i]))
  }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  const x = a as Record<string, unknown>
  const y = b as Record<string, unknown>
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => sameValue(x[k], y[k]))
}

function diffFields(base: AnyItem, own: AnyItem, skip: readonly string[] = []): FieldPatch | null {
  const set: Record<string, unknown> = {}
  const unset: string[] = []
  for (const k of new Set([...Object.keys(base), ...Object.keys(own)])) {
    if (k === 'id' || skip.includes(k) || sameValue(base[k], own[k])) continue
    if (own[k] === undefined) unset.push(k)
    else set[k] = own[k]
  }
  if (!Object.keys(set).length && !unset.length) return null
  return { set, ...(unset.length ? { unset } : {}) }
}

function applyFields<T extends AnyItem>(base: T, patch?: FieldPatch): T {
  if (!patch) return base
  const out: AnyItem = { ...base, ...patch.set }
  for (const k of patch.unset ?? []) delete out[k]
  return out as T
}

/** A patch without some of its fields; nothing when none are left. */
function without(patch: FieldPatch | undefined, drop: string[]): FieldPatch | undefined {
  if (!patch) return undefined
  const set = Object.fromEntries(Object.entries(patch.set).filter(([k]) => !drop.includes(k)))
  const unset = patch.unset?.filter((k) => !drop.includes(k))
  if (!Object.keys(set).length && !unset?.length) return undefined
  return { set, ...(unset?.length ? { unset } : {}) }
}

function only(patch: FieldPatch | undefined, keep: string[]): FieldPatch | undefined {
  return without(
    patch,
    patchedFields(patch).filter((f) => !keep.includes(f))
  )
}

/** Both patches, the second winning where they meet. */
function merged(a: FieldPatch | undefined, b: FieldPatch | undefined): FieldPatch | undefined {
  const rest = without(a, patchedFields(b))
  if (!rest || !b) return rest ?? b
  const unset = [...(rest.unset ?? []), ...(b.unset ?? [])]
  return { set: { ...rest.set, ...b.set }, ...(unset.length ? { unset } : {}) }
}

/** The fields a patch speaks for. */
export function patchedFields(patch?: FieldPatch): string[] {
  return patch ? [...Object.keys(patch.set), ...(patch.unset ?? [])] : []
}

/* ------------------------------------------------------------------- lists */

function diffList(base: AnyItem[], own: AnyItem[], prev?: ListLayer, skip?: readonly string[]): ListLayer | null {
  const baseById = new Map(base.map((it) => [it.id, it]))
  const ownIds = new Set(own.map((it) => it.id))
  const out: ListLayer = {}
  const hide = base.filter((it) => !ownIds.has(it.id)).map((it) => it.id as string)
  if (hide.length) out.hide = hide
  const add: AnyItem[] = []
  const edit: Record<string, FieldPatch> = {}
  // The content cannot show how a left-out entry was worded; the layer before
  // it still says, so trying a CV without one never costs its wording.
  for (const id of hide) if (prev?.edit?.[id]) edit[id] = prev.edit[id]
  // Nor does it show wording that is switched off.
  const off: Record<string, FieldPatch> = {}
  for (const it of own) {
    const from = baseById.get(it.id)
    if (!from) add.push(it)
    else {
      const patch = diffFields(from, it, skip)
      if (patch) edit[it.id as string] = patch
    }
  }
  for (const [id, patch] of Object.entries(prev?.off ?? {})) {
    // Typed over while it was off: the newer words are the CV's wording now.
    const kept = baseById.has(id) && without(patch, hide.includes(id) ? [] : patchedFields(edit[id]))
    if (kept) off[id] = kept
  }
  if (add.length) out.add = add
  if (Object.keys(off).length) out.off = off
  if (Object.keys(edit).length) out.edit = edit
  // An order is an override only when it is not the one the CV would have had
  // anyway. Without this, one added entry would freeze the whole list and a
  // later reordering of the base would never arrive.
  const natural = [...base.filter((it) => ownIds.has(it.id)), ...add].map((it) => it.id)
  const actual = own.map((it) => it.id)
  if (!sameValue(natural, actual)) out.order = actual as string[]
  return Object.keys(out).length ? out : null
}

function composeList<T extends AnyItem>(base: T[], layer?: ListLayer): T[] {
  if (!layer) return base
  const hide = new Set(layer.hide)
  const have = new Set(base.map((it) => it.id))
  const items = [
    ...base.filter((it) => !hide.has(it.id as string)).map((it) => applyFields(it, layer.edit?.[it.id as string])),
    // An entry sent to the base keeps its id there: never show it twice.
    ...((layer.add ?? []) as T[]).filter((it) => !have.has(it.id)),
  ]
  if (!layer.order) return items
  const byId = new Map(items.map((it) => [it.id as string, it]))
  const order = layer.order.filter((id) => byId.has(id))
  const placed = new Set(order)
  // What the base gained since the order was set goes after its neighbour
  // there, or first when it has none, rather than in a heap at the end.
  items.forEach((it, i) => {
    const id = it.id as string
    if (placed.has(id)) return
    let at = 0
    for (let j = i - 1; j >= 0; j--) {
      const k = order.indexOf(items[j].id as string)
      if (k >= 0) {
        at = k + 1
        break
      }
    }
    order.splice(at, 0, id)
    placed.add(id)
  })
  return order.map((id) => byId.get(id)!)
}

/* ----------------------------------------------------------------- content */

const listOf = (content: ResumeContent, key: string) => (content as unknown as Record<string, AnyItem[]>)[key]

/** What `own` says that `base` does not. `prev` is the layer it had before,
 *  for the wording of entries it leaves out. */
export function diffContent(base: ResumeContent, own: ResumeContent, prev?: ContentLayer): ContentLayer {
  const layer: ContentLayer = { lists: {} }
  const basics = diffFields(base.basics as AnyItem, own.basics as AnyItem)
  if (basics) layer.basics = basics
  const basicsOff = without(prev?.basicsOff, patchedFields(layer.basics))
  if (basicsOff) layer.basicsOff = basicsOff
  for (const key of LIST_KEYS) {
    const l = diffList(listOf(base, key), listOf(own, key), prev?.lists[key])
    if (l) layer.lists[key] = l
  }
  const sections = diffList(base.custom, own.custom, prev?.lists[CUSTOM], ['items'])
  if (sections) layer.lists[CUSTOM] = sections
  for (const from of base.custom) {
    const sec = own.custom.find((c) => c.id === from.id)
    if (!sec) {
      // A section left out whole: what was said inside it waits with it.
      const kept = prev?.lists[customListKey(from.id)]
      if (kept) layer.lists[customListKey(from.id)] = kept
      continue
    }
    const l = diffList(from.items, sec.items, prev?.lists[customListKey(sec.id)])
    if (l) layer.lists[customListKey(sec.id)] = l
  }
  // Never an alias of the live document.
  return structuredClone(layer)
}

/** The CV a base and a layer make together. */
export function composeContent(base: ResumeContent, layer: ContentLayer): ResumeContent {
  const out = { ...base, basics: applyFields(base.basics as AnyItem, layer.basics) } as ResumeContent
  for (const key of LIST_KEYS) {
    ;(out as unknown as Record<string, AnyItem[]>)[key] = composeList(listOf(base, key), layer.lists[key])
  }
  const baseIds = new Set(base.custom.map((c) => c.id))
  out.custom = composeList(base.custom, layer.lists[CUSTOM]).map((sec) =>
    baseIds.has(sec.id) ? { ...sec, items: composeList(sec.items, layer.lists[customListKey(sec.id)]) } : sec
  )
  return structuredClone(out)
}

/* ---------------------------------------------------------------- documents */

export const isTuned = (doc: Pick<ResumeDocument, 'baseId'>): boolean => !!doc.baseId

/** The document with its layer brought up to date with its content. A tuned
 *  CV edited while its base is gone becomes a CV of its own: there is nothing
 *  left to be different from, and the words on the page are what count. */
export function withLayer(doc: ResumeDocument, base: ResumeDocument | null): ResumeDocument {
  if (!doc.baseId) return doc
  if (!base || base.id !== doc.baseId) return detached(doc)
  return { ...doc, layer: diffContent(base.content, doc.content, doc.layer) }
}

/** The same words, no longer tied to a base. */
export function detached(doc: ResumeDocument): ResumeDocument {
  const { baseId: _base, layer: _layer, ...rest } = doc
  return rest
}

/** The document as it reads today: the base as it now stands, under this
 *  CV's own layer. Without its base it is the text it was last saved with. */
export function composeDoc(doc: ResumeDocument, base: ResumeDocument | null | undefined): ResumeDocument {
  if (!doc.baseId || !base || !doc.layer) return doc
  return { ...doc, content: composeContent(base.content, doc.layer) }
}

/** Gives every entry an id, and one that is its own: the layer finds an entry
 *  by it. Returns whether anything had to change. */
export function settleIds(content: ResumeContent): boolean {
  let changed = false
  const settle = (list: AnyItem[], prefix?: string) => {
    const seen = new Set<string>()
    for (const it of list) {
      if (!it.id || seen.has(it.id)) {
        it.id = uid(prefix)
        changed = true
      }
      seen.add(it.id)
    }
  }
  for (const key of LIST_KEYS) settle(listOf(content, key))
  settle(content.custom, 'custom')
  for (const sec of content.custom) settle(sec.items)
  return changed
}

/** A new CV on the same base. `from` is the base itself, or a CV already
 *  tuned from it, whose wording and choices the new one then starts with. */
export function tuneFrom(
  from: ResumeDocument,
  base: ResumeDocument,
  opts: { title: string; color: string; headline?: string }
): ResumeDocument {
  const now = Date.now()
  const doc: ResumeDocument = {
    ...structuredClone(from),
    id: uid('res'),
    title: opts.title,
    createdAt: now,
    updatedAt: now,
    baseId: base.id,
    color: opts.color,
  }
  if (from.id === base.id) doc.jobDescription = ''
  if (opts.headline) doc.content.basics.label = opts.headline
  return withLayer(doc, base)
}

/** The first colour no CV of this base wears yet. */
export function freeColor(siblings: Pick<ResumeDocument, 'color'>[]): string {
  const used = new Set(siblings.map((s) => s.color))
  return TUNE_COLORS.find((c) => !used.has(c)) ?? TUNE_COLORS[siblings.length % TUNE_COLORS.length]
}

export interface Family {
  base: ResumeDocument
  tuned: ResumeDocument[]
}

/** The library as families: a base with the CVs tuned from it, oldest first
 *  so a CV keeps its place, and every document that stands alone. */
export function groupFamilies(library: ResumeDocument[]): { families: Family[]; single: ResumeDocument[] } {
  const byId = new Map(library.map((d) => [d.id, d]))
  const tunedOf = new Map<string, ResumeDocument[]>()
  for (const d of library) {
    if (d.baseId && byId.has(d.baseId)) tunedOf.set(d.baseId, [...(tunedOf.get(d.baseId) ?? []), d])
  }
  const families: Family[] = []
  const single: ResumeDocument[] = []
  for (const d of library) {
    const tuned = tunedOf.get(d.id)
    if (tuned) families.push({ base: d, tuned: tuned.sort((a, b) => a.createdAt - b.createdAt) })
    else if (!d.baseId || !byId.has(d.baseId)) single.push(d)
  }
  return { families, single }
}

/* ------------------------------------------------------------------- blocks
 * A block is what a CV includes, words differently or leaves out: one entry of
 * one section. The panel and the story board both work on these. */

/** `off`: worded differently, with that wording switched off. */
export type BlockState = 'base' | 'edited' | 'off' | 'hidden' | 'own'

export interface Block {
  /** section key: 'work', 'projects', 'custom-<id>' */
  list: string
  id: string
  item: AnyItem
  state: BlockState
  /** the fields worded differently, when edited */
  fields: string[]
}

export function blockState(
  layer: ContentLayer | undefined,
  list: string,
  id: string
): { state: BlockState; fields: string[] } {
  // A whole custom section this CV added, or left out, speaks for its entries.
  if (list.startsWith('custom-')) {
    const sec = list.slice('custom-'.length)
    const sections = layer?.lists[CUSTOM]
    if (sections?.add?.some((c) => c.id === sec)) return { state: 'own', fields: [] }
    if (sections?.hide?.includes(sec)) return { state: 'hidden', fields: [] }
  }
  const l = layer?.lists[list]
  if (l?.hide?.includes(id)) return { state: 'hidden', fields: [] }
  if (l?.add?.some((it) => it.id === id)) return { state: 'own', fields: [] }
  const { fields, on } = tunedFields(layer, list, id)
  return { state: !fields.length ? 'base' : on ? 'edited' : 'off', fields }
}

/** The fields a CV words its own way in an entry (or, with `BASICS`, in the
 *  personal details), and whether that wording is switched on. */
export function tunedFields(
  layer: ContentLayer | undefined,
  list: string,
  id: string
): { fields: string[]; on: boolean } {
  const [live, off] =
    list === BASICS
      ? [layer?.basics, layer?.basicsOff]
      : [layer?.lists[list]?.edit?.[id], layer?.lists[list]?.off?.[id]]
  return { fields: [...new Set([...patchedFields(live), ...patchedFields(off)])], on: patchedFields(live).length > 0 }
}

/** An entry as this CV words it, whether or not that wording is on. */
export function inOwnWords(item: AnyItem, layer: ContentLayer | undefined, list: string, id: string): AnyItem {
  return applyFields(item, list === BASICS ? layer?.basicsOff : layer?.lists[list]?.off?.[id])
}

/** The lists a piece of content holds, with a name for a custom section. */
export function contentLists(content: ResumeContent): { list: string; name?: string; items: AnyItem[] }[] {
  return [
    ...LIST_KEYS.map((list) => ({ list: list as string, items: listOf(content, list) })),
    ...content.custom.map((sec) => ({ list: customListKey(sec.id), name: sec.name, items: sec.items as AnyItem[] })),
  ].filter((l) => l.items.length)
}

/** Every block of a tuned CV by section, left-out ones included: the base's in
 *  the base's order, then what only this CV has. */
export function blocksOf(
  doc: ResumeDocument,
  base: ResumeDocument
): { list: string; name?: string; blocks: Block[] }[] {
  const own = new Map(contentLists(doc.content).map((l) => [l.list, l]))
  const out: { list: string; name?: string; blocks: Block[] }[] = []
  const block = (list: string, item: AnyItem): Block => {
    const id = item.id as string
    const shown = own.get(list)?.items.find((it) => it.id === id)
    return { list, id, item: shown ?? item, ...blockState(doc.layer, list, id) }
  }
  for (const l of contentLists(base.content)) {
    const ids = new Set(l.items.map((it) => it.id))
    const mine = own.get(l.list)
    const added = (mine?.items ?? []).filter((it) => !ids.has(it.id))
    out.push({
      list: l.list,
      name: mine?.name ?? l.name,
      blocks: [...l.items, ...added].map((it) => block(l.list, it)),
    })
    own.delete(l.list)
  }
  // `own` is still read by `block`, so walk a copy of what is left.
  for (const l of [...own.values()])
    out.push({ list: l.list, name: l.name, blocks: l.items.map((it) => block(l.list, it)) })
  return out
}

/** How far a CV is from its base. */
export function layerStats(layer?: ContentLayer): { edited: number; hidden: number; own: number } {
  const lists = Object.values(layer?.lists ?? {})
  return {
    edited:
      (layer?.basics ? 1 : 0) +
      lists.reduce((n, l) => n + Object.keys(l.edit ?? {}).filter((id) => !l.hide?.includes(id)).length, 0),
    hidden: lists.reduce((n, l) => n + (l.hide?.length ?? 0), 0),
    own: lists.reduce((n, l) => n + (l.add?.length ?? 0), 0),
  }
}

/* ------------------------------------------------------------ layer changes
 * Each one edits a layer in place; the caller composes again afterwards. */

/** Leaves a base entry out of this CV, or brings it back. */
export function setIncluded(layer: ContentLayer, list: string, id: string, on: boolean): void {
  // Bringing back an entry of a section left out whole brings the section.
  if (on && list.startsWith('custom-')) {
    const sections = layer.lists[CUSTOM]
    if (sections?.hide) sections.hide = sections.hide.filter((s) => s !== list.slice('custom-'.length))
  }
  const l = (layer.lists[list] ??= {})
  const hide = new Set(l.hide)
  if (on) hide.delete(id)
  else hide.add(id)
  l.hide = [...hide]
}

/** Switches this CV's wording of some fields on, or off so that the base's
 *  shows. Nothing is lost either way: it is what the page prints that changes. */
export function setTuned(layer: ContentLayer, list: string, id: string, fields: string[], on: boolean): void {
  const l = list === BASICS ? null : (layer.lists[list] ??= {})
  const live = l ? l.edit?.[id] : layer.basics
  const off = l ? l.off?.[id] : layer.basicsOff
  const nextLive = on ? merged(only(off, fields), live) : without(live, fields)
  const nextOff = on ? without(off, fields) : merged(off, only(live, fields))
  if (l) {
    l.edit = { ...l.edit }
    l.off = { ...l.off }
    if (nextLive) l.edit[id] = nextLive
    else delete l.edit[id]
    if (nextOff) l.off[id] = nextOff
    else delete l.off[id]
  } else {
    layer.basics = nextLive
    layer.basicsOff = nextOff
  }
}

/** Takes fields back to the base's wording; every field when none is named. */
export function revertFields(layer: ContentLayer, list: string, id: string, field?: string): void {
  const drop = field ? [field] : tunedFields(layer, list, id).fields
  if (list === BASICS) {
    layer.basics = without(layer.basics, drop)
    layer.basicsOff = without(layer.basicsOff, drop)
    return
  }
  for (const patches of [layer.lists[list]?.edit, layer.lists[list]?.off]) {
    if (!patches?.[id]) continue
    const left = without(patches[id], drop)
    if (left) patches[id] = left
    else delete patches[id]
  }
}

/**
 * Sends this CV's wording down to the base, where every other CV that has not
 * said otherwise picks it up: one field, a whole entry, or an entry only this
 * CV had. Edits the base's content in place and says whether it found it.
 */
export function promote(base: ResumeContent, own: ResumeContent, list: string, id: string, field?: string): boolean {
  if (list === BASICS) {
    const to = base.basics as AnyItem
    const from = own.basics as AnyItem
    for (const f of field ? [field] : Object.keys({ ...to, ...from })) to[f] = structuredClone(from[f])
    return true
  }
  const custom = list.startsWith('custom-') ? list.slice('custom-'.length) : null
  const items = (c: ResumeContent) =>
    custom ? (c.custom.find((s) => s.id === custom)?.items as AnyItem[]) : listOf(c, list)
  const from = items(own)?.find((it) => it.id === id)
  if (!from) return false
  let target = items(base)
  if (!target && custom) {
    // The section itself is only here: the base gets it with this one entry.
    const sec = own.custom.find((s) => s.id === custom)!
    base.custom.push({ ...structuredClone(sec), items: [] })
    target = items(base)
  }
  const at = target.findIndex((it) => it.id === id)
  if (at < 0) target.push(structuredClone(from))
  else if (field) target[at][field] = structuredClone(from[field])
  else target[at] = structuredClone(from)
  return true
}
