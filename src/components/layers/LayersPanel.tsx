import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownToLine, ChevronDown, Eye, Plus, RotateCcw, Table2 } from 'lucide-react'
import { useT } from '@/i18n'
import { useLabel, type Label } from '@/i18n/labels'
import '@/i18n/enApp'
import {
  BASICS,
  blocksOf,
  inOwnWords,
  revertFields,
  setIncluded,
  setTuned,
  tunedFields,
  type Block,
} from '@/lib/layers'
import { DEFAULT_LABELS } from '@/lib/sections'
import { cn } from '@/lib/utils'
import { sendToBase } from '@/store/layerActions'
import { useEditorStore } from '@/store/useEditorStore'
import { useResumeStore } from '@/store/useResumeStore'
import type { ContentLayer } from '@/types/layer'
import type { ResumeDocument } from '@/types/document'
import { fieldLabel, itemSubtitle, itemTitle } from './blockNames'
import { LayerStrip } from './LayerStrip'
import { DiffText } from './DiffText'
import { NewTuneDialog } from './NewTuneDialog'
import { ColorPicker, Dot, Eyeball, NameField, StatePill, TunedSwitch } from './parts'
import { useFamily } from './useFamily'

type Item = Record<string, unknown>

/** The heading a section goes by: the base's own name for a custom one. */
export function useSectionName() {
  const L = useLabel()
  return (list: string, name?: string) => name || L((DEFAULT_LABELS[list] ?? list) as Label)
}

export function LayersPanel({ doc }: { doc: ResumeDocument }) {
  const base = useResumeStore((s) => s.base)
  return base ? <TunedPanel doc={doc} base={base} /> : <BasePanel doc={doc} />
}

function BasePanel({ doc }: { doc: ResumeDocument }) {
  const t = useT()
  const { base, tuned } = useFamily(doc)
  const [adding, setAdding] = useState(false)
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-muted-foreground">{t('layer.baseIntro')}</p>
      {tuned.length > 0 && (
        <ul className="space-y-2">
          {tuned.map((d) => (
            <li key={d.id}>
              <Link
                to={`/resume/${d.id}`}
                className="flex items-center gap-2.5 rounded-lg border border-border px-3 py-2.5 hover:bg-muted/50"
              >
                <Dot color={d.color} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{d.title}</span>
                  <LayerStrip doc={d} base={base} className="mt-1.5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn-primary btn-sm w-full" onClick={() => setAdding(true)}>
        <Plus className="h-4 w-4" /> {t('layer.new')}
      </button>
      {tuned.length > 0 && (
        <Link to={`/story/${base.id}`} className="btn-outline btn-sm w-full">
          <Table2 className="h-4 w-4" /> {t('layer.board')}
        </Link>
      )}
      {adding && <NewTuneDialog base={base} tuned={tuned} onClose={() => setAdding(false)} />}
    </div>
  )
}

function TunedPanel({ doc, base }: { doc: ResumeDocument; base: ResumeDocument }) {
  const t = useT()
  const L = useLabel()
  const sectionName = useSectionName()
  const updateDoc = useResumeStore((s) => s.updateDoc)
  const updateLayer = useResumeStore((s) => s.updateLayer)
  const setTitle = useResumeStore((s) => s.setTitle)
  const layerOff = useEditorStore((s) => s.layerOff)
  const setLayerOff = useEditorStore((s) => s.setLayerOff)
  const details = tunedFields(doc.layer, BASICS, '')
  const basics = details.fields
  return (
    <div className="space-y-5">
      {/* The stack, top layer first, as a drawing program shows it. */}
      <div className="overflow-hidden rounded-lg border border-border">
        <div
          className="border-s-4 p-2.5"
          style={{ borderInlineStartColor: doc.color, background: `${doc.color ?? '#64748b'}0f` }}
        >
          <div className="flex items-center gap-1.5">
            <Eyeball on={!layerOff} label={t('layer.mine')} onChange={(on) => setLayerOff(!on)} />
            <NameField
              value={doc.title}
              onSave={setTitle}
              label={t('layer.renameHint')}
              className="w-full text-sm font-semibold"
            />
          </div>
          <div className={cn('space-y-3 pe-1 ps-9 pt-1.5 transition-opacity', layerOff && 'opacity-40')}>
            <LayerStrip doc={doc} base={base} />
            <ColorPicker value={doc.color} onChange={(c) => updateDoc((d) => void (d.color = c))} />
          </div>
        </div>
        <Link
          to={`/resume/${base.id}`}
          className="flex items-center gap-1.5 border-s-4 border-t border-border p-2.5 text-sm hover:bg-muted/50"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center">
            <Eye className="h-4 w-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 truncate px-1.5">{base.title}</span>
          <span className="shrink-0 text-xs text-muted-foreground">{t('layer.base')}</span>
        </Link>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{t('layer.tunedIntro')}</p>

      {basics.length > 0 && (
        <section>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold">{L('Personal details')}</h3>
            <TunedSwitch
              on={details.on}
              color={doc.color}
              name={L('Personal details')}
              onChange={(on) => updateLayer((l) => setTuned(l, BASICS, '', basics, on))}
            />
          </div>
          <div className="rounded-lg border border-border p-3">
            <FieldDiffs
              list={BASICS}
              id=""
              fields={basics}
              from={base.content.basics}
              to={doc.content.basics}
              layer={doc.layer}
            />
          </div>
        </section>
      )}

      {blocksOf(doc, base).map(({ list, name, blocks }) => {
        return (
          <section key={list}>
            <div className="mb-1.5 flex min-h-[1.75rem] items-center gap-2">
              <h3 className="text-xs font-semibold">{sectionName(list, name)}</h3>
              {doc.layer?.lists[list]?.order && (
                <button
                  type="button"
                  className="btn-ghost btn-sm ms-auto h-7 text-xs"
                  title={t('layer.revert')}
                  onClick={() => updateLayer((l) => void delete l.lists[list].order)}
                >
                  <RotateCcw className="h-3 w-3" /> {t('layer.ownOrder')}
                </button>
              )}
            </div>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {blocks.map((b) => (
                <BlockRow key={b.id} block={b} doc={doc} base={base} />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

/** An entry of any document, by section and id. */
export function entryOf(doc: ResumeDocument, list: string, id: string): Item {
  const items = list.startsWith('custom-')
    ? doc.content.custom.find((c) => c.id === list.slice('custom-'.length))?.items
    : (doc.content as unknown as Record<string, Item[]>)[list]
  return (items as Item[] | undefined)?.find((it) => it.id === id) ?? {}
}

function BlockRow({ block, doc, base }: { block: Block; doc: ResumeDocument; base: ResumeDocument }) {
  const t = useT()
  const L = useLabel()
  const updateLayer = useResumeStore((s) => s.updateLayer)
  const [open, setOpen] = useState(false)
  const { list, id, item, state, fields } = block
  const name = itemTitle(list, item, L)
  const tuned = state === 'edited' || state === 'off'
  const sub = itemSubtitle(list, item)
  const text = (
    <span className={cn('min-w-0 flex-1 text-start', state === 'hidden' && 'opacity-50')}>
      <span className="block truncate text-sm">{name}</span>
      {sub && <span className="block truncate text-xs text-muted-foreground">{sub}</span>}
    </span>
  )
  return (
    <li>
      <div className="flex items-center gap-2 px-2.5 py-1.5">
        {state === 'own' ? (
          <span className="w-7 shrink-0" />
        ) : (
          <Eyeball
            on={state !== 'hidden'}
            label={t('layer.include', { name })}
            onChange={(on) => updateLayer((l) => setIncluded(l, list, id, on))}
          />
        )}
        {tuned ? (
          <>
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-1.5"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
            >
              <ChevronDown
                className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')}
              />
              {text}
            </button>
            <TunedSwitch
              on={state === 'edited'}
              color={doc.color}
              name={name}
              onChange={(on) => updateLayer((l) => setTuned(l, list, id, fields, on))}
            />
          </>
        ) : (
          <>
            {text}
            {state === 'own' && <StatePill state={state} color={doc.color} />}
          </>
        )}
        {state === 'own' && (
          <button
            type="button"
            className="btn-icon h-7 w-7 shrink-0"
            onClick={() => void sendToBase(list, id)}
            aria-label={t('layer.promote')}
            title={`${t('layer.promote')}. ${t('layer.promoteHint')}`}
          >
            <ArrowDownToLine className="h-4 w-4" />
          </button>
        )}
      </div>
      {tuned && open && (
        <div className="border-t border-border bg-surface-muted/40 p-3">
          <FieldDiffs list={list} id={id} fields={fields} from={entryOf(base, list, id)} to={item} layer={doc.layer} />
        </div>
      )}
    </li>
  )
}

/** Each reworded field: how it differs from the base, and the two ways to
 *  make them agree again. */
export function FieldDiffs({
  list,
  id,
  fields,
  from,
  to,
  layer,
}: {
  list: string
  id: string
  fields: string[]
  from: Item
  to: Item
  layer?: ContentLayer
}) {
  const t = useT()
  const L = useLabel()
  const updateLayer = useResumeStore((s) => s.updateLayer)
  // The CV's own words, also while the page shows the base's.
  const own = inOwnWords(to, layer, list, id)
  const { on } = tunedFields(layer, list, id)
  return (
    <div className="space-y-3">
      {fields.map((f) => {
        const label = L(list === BASICS && f === 'name' ? 'Full name' : fieldLabel(list, f))
        return (
          <div key={f} className="text-xs">
            <p className="font-medium">{label}</p>
            <div className="mt-1">
              <DiffText field={f} from={from[f]} to={own[f]} />
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              <button
                type="button"
                className="btn-outline btn-sm h-7 text-xs"
                onClick={() => updateLayer((l) => revertFields(l, list, id, f))}
              >
                <RotateCcw className="h-3 w-3" /> {t('layer.revert')}
              </button>
              {on && (
                <button
                  type="button"
                  className="btn-ghost btn-sm h-7 text-xs"
                  title={t('layer.promoteHint')}
                  onClick={() => void sendToBase(list, id, f)}
                >
                  <ArrowDownToLine className="h-3 w-3" /> {t('layer.promote')}
                </button>
              )}
            </div>
          </div>
        )
      })}
      {fields.length > 1 && (
        <button
          type="button"
          className="btn-ghost btn-sm h-7 w-full text-xs"
          onClick={() => updateLayer((l) => revertFields(l, list, id))}
        >
          {t('layer.revertAll')}
        </button>
      )}
    </div>
  )
}
