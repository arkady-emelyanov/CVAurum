/**
 * The layer, on the page itself. Anything this CV says its own way carries a
 * small dot in the margin, in the CV's colour; pointing at the section or the
 * entry grows the dot into a switch between this CV's wording and the base's,
 * with the changes themselves a click beside it.
 *
 * Edit chrome like ColumnBalanceHint: a sibling of the artboard inside the
 * sheet, never inside `.rm-root`, so no export ever carries a mark.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { FileDiff, Layers, RotateCcw, X } from 'lucide-react'
import { useT } from '@/i18n'
import { useLabel } from '@/i18n/labels'
import '@/i18n/enApp'
import { BASICS, blocksOf, patchedFields, setIncluded, setTuned, tunedFields, type Block } from '@/lib/layers'
import { cn } from '@/lib/utils'
import { sendToBase } from '@/store/layerActions'
import { useResumeStore } from '@/store/useResumeStore'
import { usePopoverA11y } from '@/templates/_shared/popoverA11y'
import type { ResumeDocument } from '@/types/document'
import { itemTitle } from './blockNames'
import { entryOf, FieldDiffs, useSectionName } from './LayersPanel'

interface Signal {
  key: string
  name: string
  /** what is pointed at to open the dot, and what the dot stands beside */
  zone: string
  beside: string
  /** an entry: its section and id; `basics` with no id for personal details */
  list: string
  id: string
  fields: string[]
  /** its wording is switched off: the base's is on the page */
  off?: boolean
  own?: boolean
  /** a section: entries switched off, and an order of its own */
  hidden?: Block[]
  ordered?: boolean
}

/** Everything on the page that differs from the base. */
function signalsOf(
  doc: ResumeDocument,
  base: ResumeDocument,
  names: { header: string; section: (list: string, name?: string) => string; entry: (b: Block) => string }
): Signal[] {
  const out: Signal[] = []
  const basics = tunedFields(doc.layer, BASICS, '').fields
  const live = patchedFields(doc.layer?.basics)
  const summary: string[] = basics.filter((f) => f === 'summary' || f === 'summaryNote')
  const header = basics.filter((f) => !summary.includes(f))
  if (header.length) {
    const beside = header.length === 1 && header[0] === 'label' ? 'header .rm-headline' : 'header'
    out.push({
      key: 'header',
      name: names.header,
      zone: 'header',
      beside,
      list: BASICS,
      id: '',
      fields: header,
      off: !header.some((f) => live.includes(f)),
    })
  }
  if (summary.length) {
    const at = '[data-section="summary"]'
    out.push({
      key: 'summary',
      name: names.section('summary'),
      zone: at,
      beside: at,
      list: BASICS,
      id: '',
      fields: summary,
      off: !summary.some((f) => live.includes(f)),
    })
  }
  for (const { list, name, blocks } of blocksOf(doc, base)) {
    const hidden = blocks.filter((b) => b.state === 'hidden')
    const ordered = !!doc.layer?.lists[list]?.order
    if (hidden.length || ordered) {
      const at = `[data-section="${CSS.escape(list)}"]`
      out.push({
        key: list,
        name: names.section(list, name),
        zone: at,
        beside: at,
        list,
        id: '',
        fields: [],
        hidden,
        ordered,
      })
    }
    for (const b of blocks) {
      if (b.state === 'base' || b.state === 'hidden') continue
      const at = `[data-item-id="${CSS.escape(b.id)}"]`
      out.push({
        key: `${list}/${b.id}`,
        name: names.entry(b),
        zone: at,
        beside: at,
        list,
        id: b.id,
        fields: b.fields,
        off: b.state === 'off',
        own: b.state === 'own',
      })
    }
  }
  return out
}

type Spot = Record<string, { x: number; y: number }>

export function LayerSignals({
  rootRef,
  doc,
  zoom,
}: {
  rootRef: RefObject<HTMLDivElement | null>
  doc: ResumeDocument
  zoom: number
}) {
  const base = useResumeStore((s) => s.base)
  return base && doc.layer ? <Signals rootRef={rootRef} doc={doc} base={base} zoom={zoom} /> : null
}

function Signals({
  rootRef,
  doc,
  base,
  zoom,
}: {
  rootRef: RefObject<HTMLDivElement | null>
  doc: ResumeDocument
  base: ResumeDocument
  zoom: number
}) {
  const t = useT()
  const L = useLabel()
  const updateLayer = useResumeStore((s) => s.updateLayer)
  const section = useSectionName()
  const signals = useMemo(
    () =>
      signalsOf(doc, base, {
        header: L('Personal details'),
        section,
        entry: (b) => itemTitle(b.list, b.item, L),
      }),
    // `section` is made anew on each render and reads only L
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doc, base, L]
  )
  const [spots, setSpots] = useState<Spot>({})
  const [hover, setHover] = useState<string | null>(null)
  const [open, setOpen] = useState<{ key: string; at: DOMRect } | null>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  const live = useRef(signals)
  live.current = signals

  // Page coordinates, so the sheet's zoom transform carries the dots along.
  useLayoutEffect(() => {
    const root = rootRef.current?.querySelector<HTMLElement>('.rm-root')
    if (!root) return
    const measure = () => {
      const r = root.getBoundingClientRect()
      const scale = root.offsetWidth ? r.width / root.offsetWidth : 1
      if (!(scale > 0)) return
      const next: Spot = {}
      for (const s of signals) {
        const el = root.querySelector<HTMLElement>(s.beside) ?? root.querySelector<HTMLElement>(s.zone)
        if (!el) continue
        const b = el.getBoundingClientRect()
        // An entry without a logo offers "+ Logo" in the margin of its first
        // line; the dot takes the line below.
        const line = s.id && el.querySelector('.rm-logo-btn-empty') ? 32 : 10
        next[s.key] = { x: Math.max(8, (b.left - r.left) / scale - 12), y: (b.top - r.top) / scale + line }
      }
      setSpots((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
    }
    measure()
    // Fonts, the fit and page gaps all move things after this commit.
    const watch = new ResizeObserver(measure)
    watch.observe(root)
    for (const s of signals) {
      const el = root.querySelector(s.zone)
      if (el) watch.observe(el)
    }
    const settled = setTimeout(measure, 400)
    return () => {
      watch.disconnect()
      clearTimeout(settled)
    }
  }, [signals, rootRef, zoom])

  useEffect(() => {
    const over = (e: PointerEvent) => {
      const at = e.target as Element | null
      if (!at) return
      if (layerRef.current?.contains(at))
        return setHover(at.closest<HTMLElement>('[data-signal]')?.dataset.signal ?? null)
      const root = rootRef.current?.querySelector('.rm-root')
      if (!root?.contains(at)) return setHover(null)
      // The entry pointed at before the section around it.
      const hits = live.current.filter((s) => at.closest(s.zone))
      setHover((hits.find((s) => s.id) ?? hits[0])?.key ?? null)
    }
    document.addEventListener('pointerover', over)
    return () => document.removeEventListener('pointerover', over)
  }, [rootRef])

  const current = open && signals.find((s) => s.key === open.key)
  const color = doc.color ?? '#64748b'
  return (
    <div ref={layerRef} data-layer-signals>
      {signals.map((s) => {
        const spot = spots[s.key]
        if (!spot) return null
        const wide = hover === s.key || open?.key === s.key
        const word = t(
          s.fields.length ? 'layer.edited' : s.own ? 'layer.own' : s.hidden?.length ? 'layer.hidden' : 'layer.ownOrder'
        )
        const round =
          'flex h-[22px] w-[22px] items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring coarse:h-9 coarse:w-9'
        const show = (e: { currentTarget: HTMLElement }) =>
          setOpen({ key: s.key, at: e.currentTarget.getBoundingClientRect() })
        // Hollow while something is switched off, as in the strip.
        const hollow = !!s.off || !!s.hidden
        return (
          <div
            key={s.key}
            data-signal={s.key}
            // Sized in screen pixels whatever the zoom. The dot grows where it
            // stands: one that moved as it opened would slip out from under
            // the click.
            className="absolute z-10"
            style={{ left: spot.x, top: spot.y, transform: `translate(-50%, -50%) scale(${1 / zoom})` }}
          >
            {/* The layer switch: this CV's wording, or the base's. Where there
                are not two wordings to switch between, the list of what is
                left out. */}
            <button
              type="button"
              className={round}
              {...(s.fields.length
                ? {
                    role: 'switch',
                    'aria-checked': !s.off,
                    'aria-label': t('layer.tunedOf', { name: s.name }),
                    title: t(s.off ? 'layer.toMine' : 'layer.toBase'),
                    onClick: () => updateLayer((l) => setTuned(l, s.list, s.id, s.fields, !!s.off)),
                  }
                : {
                    'aria-label': `${s.name}: ${word}`,
                    'aria-haspopup': 'dialog' as const,
                    'aria-expanded': open?.key === s.key,
                    title: word,
                    onClick: show,
                  })}
            >
              <span
                className={cn(
                  'flex items-center justify-center rounded-full transition-all duration-100',
                  wide ? 'h-[22px] w-[22px] shadow-sm' : 'h-[7px] w-[7px]',
                  hollow ? 'bg-white' : 'text-white'
                )}
                style={hollow ? { border: `1.5px solid ${color}`, color } : { background: color }}
              >
                {wide && <Layers className="h-3 w-3" aria-hidden />}
              </span>
            </button>
            {wide && s.fields.length > 0 && (
              <button
                type="button"
                className={cn(
                  round,
                  'absolute end-full top-0 me-0.5 border border-border bg-surface text-foreground shadow-sm'
                )}
                aria-label={`${t('layer.seeChanges')}: ${s.name}`}
                aria-haspopup="dialog"
                aria-expanded={open?.key === s.key}
                title={t('layer.seeChanges')}
                onClick={show}
              >
                <FileDiff className="h-3 w-3" aria-hidden />
              </button>
            )}
          </div>
        )
      })}
      {open && current && (
        <SignalCard signal={current} at={open.at} doc={doc} base={base} color={color} onClose={() => setOpen(null)} />
      )}
    </div>
  )
}

const CARD_W = 340

function SignalCard({
  signal: s,
  at,
  doc,
  base,
  color,
  onClose,
}: {
  signal: Signal
  at: DOMRect
  doc: ResumeDocument
  base: ResumeDocument
  color: string
  onClose: () => void
}) {
  const t = useT()
  const L = useLabel()
  const updateLayer = useResumeStore((st) => st.updateLayer)
  const panel = useRef<HTMLDivElement>(null)
  usePopoverA11y(true, onClose, panel)
  // Below the button, or above it where the window has more room there.
  const below = window.innerHeight - at.bottom
  const up = below < 280 && at.top > below
  const entry = (d: ResumeDocument) => (s.list === BASICS ? d.content.basics : entryOf(d, s.list, s.id))
  return createPortal(
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-label={s.name}
        tabIndex={-1}
        className="card fixed z-50 flex max-w-[calc(100vw-1rem)] flex-col overflow-hidden border-t-4 shadow-float outline-none"
        style={{
          width: CARD_W,
          left: Math.max(8, Math.min(at.left, window.innerWidth - CARD_W - 8)),
          maxHeight: Math.min(440, (up ? at.top : below) - 16),
          borderTopColor: color,
          ...(up ? { bottom: window.innerHeight - at.top + 6 } : { top: at.bottom + 6 }),
        }}
      >
        <div className="flex items-center gap-2 border-b border-border py-1.5 pe-1.5 ps-3">
          <p className="min-w-0 flex-1 truncate text-sm font-medium">{s.name}</p>
          <button type="button" className="btn-icon h-7 w-7" onClick={onClose} aria-label={t('ui.close')}>
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-3 overflow-y-auto p-3">
          {s.fields.length > 0 && (
            <FieldDiffs
              list={s.list}
              id={s.id}
              fields={s.fields}
              from={entry(base)}
              to={entry(doc)}
              layer={doc.layer}
            />
          )}
          {s.own && (
            <div className="text-xs">
              <p className="text-muted-foreground">{t('layer.ownHint')}</p>
              <button
                type="button"
                className="btn-outline btn-sm mt-2 h-7 text-xs"
                title={t('layer.promoteHint')}
                onClick={() => void sendToBase(s.list, s.id)}
              >
                {t('layer.promote')}
              </button>
            </div>
          )}
          {!!s.hidden?.length && (
            <div>
              <p className="text-xs text-muted-foreground">{t('layer.leftOutHere')}</p>
              <ul className="mt-1 space-y-0.5">
                {s.hidden.map((b) => (
                  <li key={b.id} className="flex items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">{itemTitle(b.list, b.item, L)}</span>
                    <button
                      type="button"
                      className="btn-ghost btn-sm h-7 shrink-0 text-xs"
                      onClick={() => updateLayer((l) => setIncluded(l, b.list, b.id, true))}
                    >
                      {t('layer.restore')}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {s.ordered && (
            <div className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1">{t('layer.ownOrder')}</span>
              <button
                type="button"
                className="btn-ghost btn-sm h-7 shrink-0 text-xs"
                onClick={() => updateLayer((l) => void delete l.lists[s.list].order)}
              >
                <RotateCcw className="h-3 w-3" /> {t('layer.revert')}
              </button>
            </div>
          )}
        </div>
      </div>
    </>,
    document.body
  )
}
