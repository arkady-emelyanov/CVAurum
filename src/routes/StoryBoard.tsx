import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Eye, EyeOff, Minus, Plus, Sparkles } from 'lucide-react'
import { useT } from '@/i18n'
import { useLabel } from '@/i18n/labels'
import '@/i18n/enApp'
import { itemSubtitle, itemTitle, fieldLabel } from '@/components/layers/blockNames'
import { LayerStrip } from '@/components/layers/LayerStrip'
import { DiffText } from '@/components/layers/DiffText'
import { entryOf, useSectionName } from '@/components/layers/LayersPanel'
import { NewTuneDialog } from '@/components/layers/NewTuneDialog'
import { Dot, NameField, TunedSwitch } from '@/components/layers/parts'
import { Logo } from '@/components/ui/Logo'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { BASICS, blockState, contentLists, inOwnWords, setIncluded, setTuned, tunedFields } from '@/lib/layers'
import { valueLines } from '@/lib/textDiff'
import { cn } from '@/lib/utils'
import { useTitle } from '@/lib/useTitle'
import { changeStoredLayer, renameStored } from '@/store/layerActions'
import { useAppStore } from '@/store/useAppStore'
import type { ResumeDocument } from '@/types/document'

type Item = Record<string, unknown> & { id?: string }
interface Row {
  id: string
  item: Item
  inBase: boolean
}

/** Every entry any CV of the family holds, by section: the base's, then those
 *  only some CV has. */
function boardRows(base: ResumeDocument, tuned: ResumeDocument[]): { list: string; name?: string; rows: Row[] }[] {
  const sections = new Map<string, { list: string; name?: string; rows: Row[] }>()
  ;[base, ...tuned].forEach((doc, i) => {
    for (const { list, name, items } of contentLists(doc.content)) {
      const sec = sections.get(list) ?? { list, name, rows: [] }
      sections.set(list, sec)
      for (const item of items) {
        const id = item.id as string
        if (!sec.rows.some((r) => r.id === id)) sec.rows.push({ id, item, inBase: i === 0 })
      }
    }
  })
  return [...sections.values()]
}

/** The whole family at once: a row for each entry, a column for each CV. */
export function StoryBoard() {
  const t = useT()
  const L = useLabel()
  useTitle(t('layer.boardTitle'))
  const { id } = useParams<{ id: string }>()
  const library = useAppStore((s) => s.library)
  const loaded = useAppStore((s) => s.libraryLoaded)
  const refresh = useAppStore((s) => s.refreshLibrary)
  const sectionName = useSectionName()
  const [adding, setAdding] = useState(false)
  const [wording, setWording] = useState(true)
  const [onlyChanged, setOnlyChanged] = useState(false)
  useEffect(() => {
    void refresh()
  }, [refresh])

  const base = library.find((d) => d.id === id)
  const tuned = useMemo(
    () => library.filter((d) => d.baseId === id).sort((a, b) => a.createdAt - b.createdAt),
    [library, id]
  )
  const sections = useMemo(() => {
    const all = base ? boardRows(base, tuned) : []
    if (!onlyChanged) return all
    return all
      .map((sec) => ({
        ...sec,
        rows: sec.rows.filter((r) => tuned.some((d) => blockState(d.layer, sec.list, r.id).state !== 'base')),
      }))
      .filter((sec) => sec.rows.length || tuned.some((d) => d.layer?.lists[sec.list]?.order))
  }, [base, tuned, onlyChanged])
  // The headline always has a row: it is what tells the CVs apart.
  const basics = useMemo(
    () => [...new Set(['label', ...tuned.flatMap((d) => tunedFields(d.layer, BASICS, '').fields)])],
    [tuned]
  )

  if (!base) {
    if (!loaded) return <div className="min-h-screen bg-background" aria-busy />
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background text-foreground">
        <h1 className="text-lg font-semibold">{t('layer.noBoard')}</h1>
        <Link to="/app" className="btn-primary">
          {t('layer.backToCvs')}
        </Link>
      </div>
    )
  }

  const stickyCol = 'sticky start-0 z-10 bg-background'
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex items-center gap-2 border-b border-border px-4 py-3 sm:px-6">
        <Logo compact />
        <Link to="/app" className="btn-ghost btn-sm">
          <ArrowLeft className="flip-rtl h-4 w-4" /> <span className="hidden sm:inline">{t('layer.backToCvs')}</span>
        </Link>
        <div className="ms-auto flex items-center gap-2">
          <ThemeToggle />
          <button type="button" className="btn-primary btn-sm" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" /> {t('layer.newShort')}
          </button>
        </div>
      </header>
      <main className="px-4 py-6 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">{base.title}</h1>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">{t('layer.boardIntro')}</p>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-primary"
              checked={wording}
              onChange={(e) => setWording(e.target.checked)}
            />
            {t('layer.showWording')}
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-primary"
              checked={onlyChanged}
              onChange={(e) => setOnlyChanged(e.target.checked)}
            />
            {t('layer.onlyChanged')}
          </label>
        </div>

        <div className="mt-4 max-h-[calc(100vh-15rem)] overflow-auto rounded-xl border border-border">
          <table
            className="w-full table-fixed border-separate border-spacing-0 text-sm"
            style={{ minWidth: `${11 + tuned.length * 15}rem` }}
          >
            <thead>
              <tr>
                <th
                  scope="col"
                  className={cn(
                    stickyCol,
                    'top-0 z-30 w-44 border-b border-border px-4 py-3 text-start align-top font-medium sm:w-64'
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Dot /> <span className="truncate">{base.title}</span>
                    <span className="shrink-0 text-xs font-normal text-muted-foreground">{t('layer.base')}</span>
                  </span>
                  <Link
                    to={`/resume/${base.id}`}
                    className="mt-1 inline-block text-xs font-normal underline underline-offset-2"
                  >
                    {t('layer.open')}
                  </Link>
                </th>
                {tuned.map((d) => (
                  <th
                    key={d.id}
                    scope="col"
                    className="sticky top-0 z-20 border-b border-t-4 border-b-border bg-background px-3 py-2.5 text-start align-top font-medium"
                    style={{ borderTopColor: d.color }}
                  >
                    <NameField
                      value={d.title}
                      onSave={(v) => void renameStored(d.id, v)}
                      label={t('layer.renameHint')}
                      className="-ms-1.5 w-full font-medium"
                    />
                    <LayerStrip doc={d} base={base} className="mt-1.5" />
                    <Link
                      to={`/resume/${d.id}`}
                      className="mt-1 inline-block text-xs font-normal underline underline-offset-2"
                    >
                      {t('layer.open')}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {basics.map((f) => (
                <tr key={f}>
                  <th
                    scope="row"
                    className={cn(stickyCol, 'border-b border-border px-4 py-2.5 text-start align-top font-normal')}
                  >
                    <span className="block text-xs text-muted-foreground">
                      {L(f === 'name' ? 'Full name' : fieldLabel(BASICS, f))}
                    </span>
                    <span className="line-clamp-3">
                      {valueLines(f, (base.content.basics as Item)[f], L('Logo image')).join(' · ') || t('layer.empty')}
                    </span>
                  </th>
                  {tuned.map((d) => (
                    <td key={d.id} className="border-b border-border px-3 py-2.5 align-top text-xs">
                      {!tunedFields(d.layer, BASICS, '').fields.includes(f) ? (
                        <span className="text-muted-foreground">{t('layer.asBase')}</span>
                      ) : wording ? (
                        <DiffText
                          field={f}
                          from={(base.content.basics as Item)[f]}
                          to={inOwnWords(d.content.basics as Item, d.layer, BASICS, '')[f]}
                        />
                      ) : (
                        <span className="line-clamp-3">
                          {valueLines(f, (d.content.basics as Item)[f], L('Logo image')).join(' · ') ||
                            t('layer.empty')}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              {sections.map(({ list, name, rows }) => (
                <SectionRows
                  key={list}
                  list={list}
                  heading={sectionName(list, name)}
                  rows={rows}
                  base={base}
                  wording={wording}
                  tuned={tuned}
                  stickyCol={stickyCol}
                />
              ))}
            </tbody>
          </table>
        </div>
      </main>
      {adding && <NewTuneDialog base={base} tuned={tuned} onClose={() => setAdding(false)} />}
    </div>
  )
}

function SectionRows({
  list,
  heading,
  rows,
  base,
  wording,
  tuned,
  stickyCol,
}: {
  list: string
  heading: string
  rows: Row[]
  base: ResumeDocument
  wording: boolean
  tuned: ResumeDocument[]
  stickyCol: string
}) {
  const t = useT()
  const L = useLabel()
  return (
    <>
      <tr>
        <th
          scope="rowgroup"
          className={cn(
            stickyCol,
            'border-b border-border bg-surface-muted px-4 py-1.5 text-start text-xs font-semibold'
          )}
        >
          {heading}
        </th>
        {tuned.map((d) => (
          <td key={d.id} className="border-b border-border bg-surface-muted px-3 py-1.5 text-xs">
            {d.layer?.lists[list]?.order && t('layer.ownOrder')}
          </td>
        ))}
      </tr>
      {rows.map((r) => {
        const sub = itemSubtitle(list, r.item)
        return (
          <tr key={r.id}>
            <th
              scope="row"
              className={cn(stickyCol, 'border-b border-border px-4 py-2 text-start align-top font-normal')}
            >
              <span className="block truncate">{itemTitle(list, r.item, L)}</span>
              {sub && <span className="block truncate text-xs text-muted-foreground">{sub}</span>}
            </th>
            {tuned.map((d) => (
              <Cell key={d.id} doc={d} base={base} wording={wording} list={list} row={r} />
            ))}
          </tr>
        )
      })}
    </>
  )
}

function Cell({
  doc,
  base,
  wording,
  list,
  row,
}: {
  doc: ResumeDocument
  base: ResumeDocument
  wording: boolean
  list: string
  row: Row
}) {
  const t = useT()
  const L = useLabel()
  const { state, fields } = blockState(doc.layer, list, row.id)
  const td = 'border-b border-border px-3 py-1.5 align-top'
  if (!row.inBase) {
    const here = state === 'own'
    return (
      <td className={td}>
        <span className={cn('flex h-8 items-center gap-1.5 px-2 text-xs', !here && 'text-muted-foreground')}>
          {here ? <Sparkles className="h-3.5 w-3.5" aria-hidden /> : <Minus className="h-3.5 w-3.5" aria-hidden />}
          {here ? t('layer.own') : <span className="sr-only">{t('layer.notHere')}</span>}
        </span>
      </td>
    )
  }
  const on = state !== 'hidden'
  const Icon = on ? Eye : EyeOff
  const tuned = state === 'edited' || state === 'off'
  const said = tuned
    ? t('layer.editedFields', { fields: fields.map((f) => L(fieldLabel(list, f))).join(', ') })
    : t(on ? 'layer.asBase' : 'layer.hidden')
  return (
    <td className={td}>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={`${t('layer.cell', { name: itemTitle(list, row.item, L), cv: doc.title })}. ${said}`}
          title={said}
          className={cn(
            'flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-md border px-2 text-xs transition-colors hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring coarse:h-10',
            on ? 'border-transparent' : 'border-dashed border-border text-muted-foreground'
          )}
          style={on ? { background: `${doc.color ?? '#64748b'}${state === 'edited' ? '38' : '14'}` } : undefined}
          onClick={() => void changeStoredLayer(doc.id, (l) => setIncluded(l, list, row.id, !on))}
        >
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
        </button>
        {tuned && (
          <TunedSwitch
            on={state === 'edited'}
            color={doc.color}
            name={t('layer.cell', { name: itemTitle(list, row.item, L), cv: doc.title })}
            onChange={(v) => void changeStoredLayer(doc.id, (l) => setTuned(l, list, row.id, fields, v))}
          />
        )}
      </div>
      {wording && tuned && (
        <dl className={cn('space-y-1.5 px-2 pb-1 pt-2 text-xs', state === 'off' && 'opacity-60')}>
          {fields.map((f) => (
            <div key={f}>
              <dt className="text-muted-foreground">{L(fieldLabel(list, f))}</dt>
              <dd>
                <DiffText
                  field={f}
                  from={entryOf(base, list, row.id)[f]}
                  to={inOwnWords(entryOf(doc, list, row.id), doc.layer, list, row.id)[f]}
                />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </td>
  )
}
