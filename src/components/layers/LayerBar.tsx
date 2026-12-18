import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, EyeOff, Plus, Table2 } from 'lucide-react'
import { useT } from '@/i18n'
import '@/i18n/enApp'
import { cn } from '@/lib/utils'
import { useEditorStore } from '@/store/useEditorStore'
import type { ResumeDocument } from '@/types/document'
import { NewTuneDialog } from './NewTuneDialog'
import { Dot } from './parts'
import { useFamily } from './useFamily'

/**
 * Which layer is being edited, always in sight: the base story and each CV
 * tuned from it, one click apart. The line under the bar takes the open CV's
 * colour, so it is clear which one is on screen without reading a word.
 */
export function LayerBar({ doc }: { doc: ResumeDocument }) {
  const t = useT()
  const { base, tuned } = useFamily(doc)
  const layerOff = useEditorStore((s) => s.layerOff)
  const setLayerOff = useEditorStore((s) => s.setLayerOff)
  const [adding, setAdding] = useState(false)
  // The open CV is never the one scrolled out of sight on a narrow screen.
  const current = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [tuned.length])
  const isBase = doc.id === base.id
  return (
    <div
      className="flex h-10 shrink-0 items-center gap-2 border-b-2 border-border bg-surface px-2 sm:px-3"
      style={doc.color ? { borderColor: doc.color } : undefined}
    >
      <nav
        aria-label={t('layer.bar')}
        className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]"
      >
        {[base, ...tuned].map((d) => {
          const here = d.id === doc.id
          return (
            <Link
              key={d.id}
              ref={here ? current : undefined}
              to={`/resume/${d.id}`}
              aria-current={here ? 'page' : undefined}
              title={d.id === base.id ? `${d.title} (${t('layer.base')})` : d.title}
              className={cn(
                'flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors',
                here
                  ? 'border-border bg-muted text-foreground'
                  : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
              style={here && d.color ? { borderColor: d.color, background: `${d.color}1f` } : undefined}
            >
              <Dot color={d.id === base.id ? undefined : d.color} />
              <span className="max-w-[10rem] truncate">{d.title}</span>
            </Link>
          )
        })}
      </nav>
      <button
        type="button"
        className="btn-ghost btn-sm h-7 shrink-0"
        onClick={() => setAdding(true)}
        aria-label={t('layer.newShort')}
        title={t('layer.newShort')}
      >
        <Plus className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{t('layer.newShort')}</span>
      </button>
      <span className="ms-auto hidden min-w-0 truncate text-xs text-muted-foreground lg:block">
        {isBase && tuned.length > 0 && t('layer.flowsDown')}
      </span>
      {!isBase && (
        <button
          type="button"
          role="switch"
          aria-checked={!layerOff}
          aria-label={t('layer.mine')}
          title={t('layer.mineHint')}
          className="btn-ghost btn-sm ms-auto h-7 shrink-0 lg:ms-0"
          onClick={() => setLayerOff(!layerOff)}
        >
          {layerOff ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span className="hidden md:inline">{t('layer.mine')}</span>
        </button>
      )}
      {tuned.length > 0 && (
        <Link
          to={`/story/${base.id}`}
          className="btn-ghost btn-sm h-7 shrink-0"
          title={t('layer.boardHint')}
          aria-label={t('layer.board')}
        >
          <Table2 className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{t('layer.board')}</span>
        </Link>
      )}
      {adding && <NewTuneDialog base={base} tuned={tuned} onClose={() => setAdding(false)} />}
    </div>
  )
}
