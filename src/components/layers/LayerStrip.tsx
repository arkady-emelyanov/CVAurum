import { Fragment, useMemo } from 'react'
import { useT } from '@/i18n'
import { useLabel } from '@/i18n/labels'
import '@/i18n/enApp'
import { BASICS, blocksOf, layerStats, tunedFields, type BlockState } from '@/lib/layers'
import { cn } from '@/lib/utils'
import type { ResumeDocument } from '@/types/document'
import { itemTitle } from './blockNames'

const WORD = {
  base: 'layer.asBase',
  edited: 'layer.edited',
  off: 'layer.inBase',
  hidden: 'layer.hidden',
  own: 'layer.own',
} as const

/** The CV drawn small: a tick for the personal details and one for each entry,
 *  a gap between sections. Pale is the base showing through, solid is this
 *  CV's own wording, and an empty outline is an entry switched off. */
export function LayerStrip({
  doc,
  base,
  className,
}: {
  doc: ResumeDocument
  base: ResumeDocument
  className?: string
}) {
  const t = useT()
  const L = useLabel()
  const details = useMemo(() => tunedFields(doc.layer, BASICS, ''), [doc.layer])
  const groups = useMemo(
    () => [
      [
        {
          id: 'basics',
          name: L('Personal details'),
          state: (details.fields.length ? (details.on ? 'edited' : 'off') : 'base') as BlockState,
        },
      ],
      ...blocksOf(doc, base).map((s) =>
        s.blocks.map((b) => ({ id: `${b.list}/${b.id}`, name: itemTitle(b.list, b.item, L), state: b.state }))
      ),
    ],
    [doc, base, details, L]
  )
  // The ticks are for the eye; a screen reader gets the same in one line.
  const { edited, hidden, own } = layerStats(doc.layer)
  const said = [
    edited && t('layer.statEdited', { n: edited }),
    hidden && t('layer.statHidden', { n: hidden }),
    own && t('layer.statOwn', { n: own }),
  ].filter(Boolean)
  const color = doc.color ?? '#64748b'
  return (
    <span
      role="img"
      aria-label={said.join(', ') || t('layer.follows')}
      className={cn('flex h-3 w-full items-stretch gap-[3px]', className)}
    >
      {groups.map((g, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="w-1 shrink-0" />}
          {g.map((b) => (
            <span
              key={b.id}
              title={`${b.name}: ${t(WORD[b.state])}`}
              className={cn(
                'min-w-[2px] max-w-[1.25rem] flex-1 rounded-[2px]',
                b.state === 'hidden' && 'border border-muted-foreground/50'
              )}
              style={
                b.state === 'hidden'
                  ? undefined
                  : {
                      background: b.state === 'base' || b.state === 'off' ? `${color}40` : color,
                      ...(b.state === 'off' ? { boxShadow: `inset 0 0 0 1px ${color}` } : {}),
                    }
              }
            />
          ))}
        </Fragment>
      ))}
    </span>
  )
}
