import { Fragment, useMemo } from 'react'
import { useT } from '@/i18n'
import { useLabel } from '@/i18n/labels'
import '@/i18n/enApp'
import { diffLines, trimSame, valueLines } from '@/lib/textDiff'

/** One field's change against the base: what went is struck through, what
 *  came is underlined, so neither is told by its colour alone. */
export function DiffText({ field, from, to }: { field: string; from: unknown; to: unknown }) {
  const t = useT()
  const L = useLabel()
  const image = L('Logo image')
  const lines = useMemo(
    () => diffLines(valueLines(field, from, image), valueLines(field, to, image)),
    [field, from, to, image]
  )
  // Bold, a link, another picture: changed, with the same words.
  if (!lines.length) return <p className="text-muted-foreground">{t('layer.sameWords')}</p>
  return (
    <div className="space-y-1 break-words leading-relaxed">
      {lines.map((parts, i) => (
        <p key={i}>
          {trimSame(parts).map((p, j) => (
            <Fragment key={j}>
              {j > 0 && ' '}
              {p.kind === 'same' ? (
                p.text
              ) : p.kind === 'del' ? (
                <del className="rounded-sm bg-danger/10 px-0.5 text-foreground/70 decoration-danger">{p.text}</del>
              ) : (
                <ins className="rounded-sm bg-emerald-500/15 px-0.5 text-foreground decoration-emerald-600 underline-offset-2">
                  {p.text}
                </ins>
              )}
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  )
}
