import { Eye, EyeOff, Layers, RotateCcw, Sparkles } from 'lucide-react'
import { useEffect, useState, type Ref } from 'react'
import { useT } from '@/i18n'
import { useLabel } from '@/i18n/labels'
import '@/i18n/enApp'
import { blockState, setIncluded, TUNE_COLORS, type BlockState } from '@/lib/layers'
import { cn } from '@/lib/utils'
import { useEditorStore } from '@/store/useEditorStore'
import { useResumeStore } from '@/store/useResumeStore'
import type { ContentLayer } from '@/types/layer'
import type { ResumeDocument } from '@/types/document'
import { itemTitle } from './blockNames'

/** A CV's colour, or a hollow ring for a base story. */
export function Dot({ color, className }: { color?: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-block h-2.5 w-2.5 shrink-0 rounded-full',
        !color && 'border-2 border-muted-foreground',
        className
      )}
      style={color ? { background: color } : undefined}
    />
  )
}

const STATE = {
  hidden: { icon: EyeOff, key: 'layer.hidden' },
  own: { icon: Sparkles, key: 'layer.own' },
} as const

/** What a CV did to an entry. The word is in full ink and the colour is only
 *  around it, so every CV colour reads in light and in dark. */
export function StatePill({ state, color }: { state: 'hidden' | 'own'; color?: string }) {
  const t = useT()
  const { icon: Icon, key } = STATE[state]
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-border px-1.5 py-0.5 text-[10px] font-medium',
        state === 'hidden' ? 'text-muted-foreground' : 'text-foreground'
      )}
      style={state !== 'hidden' && color ? { borderColor: color, background: `${color}1f` } : undefined}
    >
      <Icon className="h-3 w-3" aria-hidden /> {t(key)}
    </span>
  )
}

/** A CV's wording of something, as a layer: on shows it, off shows the base's
 *  and keeps it for later. What shows is what prints. */
export function TunedSwitch({
  on,
  color,
  name,
  onChange,
}: {
  on: boolean
  color?: string
  name: string
  onChange: (on: boolean) => void
}) {
  const t = useT()
  const tint = color ?? '#64748b'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={t('layer.tunedOf', { name })}
      title={t(on ? 'layer.toBase' : 'layer.toMine')}
      onClick={() => onChange(!on)}
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 text-[11px] font-medium transition-colors hover:border-foreground/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring coarse:h-9',
        on ? 'text-foreground' : 'border-dashed border-muted-foreground/50 text-muted-foreground'
      )}
      style={on ? { borderColor: tint, background: `${tint}1f` } : undefined}
    >
      <Layers className="h-3 w-3" aria-hidden /> {t(on ? 'layer.edited' : 'layer.inBase')}
    </button>
  )
}

/** A layer's eye: what it stands beside is on the page, or is not. */
export function Eyeball({
  on,
  label,
  onChange,
  className,
}: {
  on: boolean
  label: string
  onChange: (on: boolean) => void
  className?: string
}) {
  const Icon = on ? Eye : EyeOff
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={label}
      onClick={() => onChange(!on)}
      className={cn(
        'btn-icon h-7 w-7 shrink-0 coarse:h-10 coarse:w-10',
        on ? 'text-foreground' : 'text-muted-foreground/60',
        className
      )}
    >
      <Icon className="h-4 w-4" aria-hidden />
    </button>
  )
}

/** Over the page while a CV's own layer is off: what is on show, and the way
 *  back. */
export function BaseViewPill() {
  const t = useT()
  const name = useResumeStore((s) => s.base?.title ?? '')
  return (
    <div className="pointer-events-none sticky top-3 z-20 flex h-0 items-start justify-center overflow-visible">
      <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-border bg-surface/95 py-1 pe-1 ps-3 text-xs font-medium text-foreground shadow-float backdrop-blur">
        <Dot />
        <span className="max-w-[60vw] truncate">{t('layer.seeingBase', { name })}</span>
        <button
          type="button"
          className="rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-semibold text-primary-foreground transition hover:brightness-110"
          onClick={() => useEditorStore.getState().setLayerOff(false)}
        >
          {t('layer.showMine')}
        </button>
      </div>
    </div>
  )
}

export function ColorPicker({ value, onChange }: { value?: string; onChange: (color: string) => void }) {
  const t = useT()
  return (
    <div role="radiogroup" aria-label={t('layer.color')} className="flex flex-wrap gap-1.5">
      {TUNE_COLORS.map((c, i) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={t('layer.colorN', { n: i + 1 })}
          className={cn(
            'h-7 w-7 rounded-full ring-offset-2 ring-offset-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            value === c && 'ring-2 ring-foreground'
          )}
          style={{ background: c }}
          onClick={() => onChange(c)}
        />
      ))}
    </div>
  )
}

/** The entries of one section the base has and the open CV leaves out, each a
 *  click from coming back. */
export function LeftOut({
  base,
  layer,
  sectionKey,
}: {
  base: ResumeDocument
  layer?: ContentLayer
  sectionKey: string
}) {
  const t = useT()
  const L = useLabel()
  const updateLayer = useResumeStore((s) => s.updateLayer)
  const custom = sectionKey.startsWith('custom-') ? sectionKey.slice('custom-'.length) : null
  const items: { id?: string }[] = custom
    ? (base.content.custom.find((c) => c.id === custom)?.items ?? [])
    : ((base.content as unknown as Record<string, { id?: string }[]>)[sectionKey] ?? [])
  const out = items.filter((it) => blockState(layer, sectionKey, it.id as string).state === 'hidden')
  if (!out.length) return null
  return (
    <div className="rounded-lg border border-dashed border-border px-2.5 py-2">
      <p className="text-[11px] font-medium text-muted-foreground">{t('layer.leftOutHere')}</p>
      <ul className="mt-1 space-y-0.5">
        {out.map((it) => (
          <li key={it.id} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{itemTitle(sectionKey, it, L)}</span>
            <button
              type="button"
              className="btn-ghost btn-sm h-7 shrink-0"
              onClick={() => updateLayer((l) => setIncluded(l, sectionKey, it.id as string, true))}
            >
              <RotateCcw className="h-3.5 w-3.5" /> {t('layer.restore')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A name that is edited where it stands: saved on Enter or on leaving it,
 *  put back on Escape or when left empty. */
export function NameField({
  value,
  onSave,
  className,
  label,
  inputRef,
}: {
  value: string
  onSave: (v: string) => void
  className?: string
  label: string
  inputRef?: Ref<HTMLInputElement>
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    const v = draft?.trim()
    // The new name stays up until it comes back saved, so the old one does
    // not flash past in between.
    if (v && v !== value) onSave(v)
    else setDraft(null)
  }
  useEffect(() => setDraft(null), [value])
  return (
    <input
      ref={inputRef}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          setDraft(value)
          // blur after the draft is back, so leaving saves nothing
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur())
        }
      }}
      aria-label={label}
      title={label}
      className={cn(
        'min-w-0 text-ellipsis rounded-md border border-transparent bg-transparent px-1.5 py-0.5 hover:border-border focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring',
        className
      )}
    />
  )
}
