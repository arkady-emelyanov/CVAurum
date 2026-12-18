import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'
import { useT } from '@/i18n'
import { useLabel } from '@/i18n/labels'
import '@/i18n/enApp'
import { freeColor } from '@/lib/layers'
import { createTuned } from '@/store/layerActions'
import { useAppStore } from '@/store/useAppStore'
import { useEditorStore } from '@/store/useEditorStore'
import { usePopoverA11y } from '@/templates/_shared/popoverA11y'
import type { ResumeDocument } from '@/types/document'
import { ColorPicker } from './parts'

/** Names a new CV on a base story, gives it a colour, and opens it. */
export function NewTuneDialog({
  base,
  tuned,
  onClose,
}: {
  base: ResumeDocument
  tuned: ResumeDocument[]
  onClose: () => void
}) {
  const t = useT()
  const L = useLabel()
  const navigate = useNavigate()
  const toast = useAppStore((s) => s.toast)
  const [title, setTitle] = useState('')
  const [color, setColor] = useState(() => freeColor(tuned))
  const [headline, setHeadline] = useState(true)
  const [from, setFrom] = useState(base.id)
  const [busy, setBusy] = useState(false)
  const panel = useRef<HTMLFormElement>(null)
  usePopoverA11y(true, onClose, panel)

  const submit = async () => {
    const name = title.trim()
    if (!name || busy) return
    setBusy(true)
    try {
      const id = await createTuned(from, { title: name, color, headline: headline ? name : undefined })
      useEditorStore.getState().setLeftTab('layers')
      useEditorStore.getState().setLeftOpen(true)
      onClose()
      navigate(`/resume/${id}`)
      toast(t('layer.created', { title: name }), 'success')
    } catch (e) {
      console.error(e)
      setBusy(false)
      toast(t('layer.saveFailed'), 'error')
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <form
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-tune-title"
        tabIndex={-1}
        className="relative z-10 max-h-full w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-border bg-surface p-6 shadow-float outline-none"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div>
          <div className="flex items-center justify-between">
            <h2 id="new-tune-title" className="text-lg font-semibold">
              {t('layer.new')}
            </h2>
            <button type="button" className="btn-icon" onClick={onClose} aria-label={t('ui.close')}>
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{t('layer.dialogBody')}</p>
        </div>
        <label className="block">
          <span className="label">{t('layer.name')}</span>
          <input
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            className="input"
            value={title}
            placeholder={t('layer.namePh')}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="h-4 w-4 accent-primary"
            checked={headline}
            onChange={(e) => setHeadline(e.target.checked)}
          />
          {t('layer.useHeadline')}
        </label>
        <div>
          <span className="label">{t('layer.color')}</span>
          <ColorPicker value={color} onChange={setColor} />
        </div>
        {tuned.length > 0 && (
          <label className="block">
            <span className="label">{t('layer.startFrom')}</span>
            <select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>
              <option value={base.id}>
                {t('layer.base')}: {base.title}
              </option>
              {tuned.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-ghost btn-sm" onClick={onClose}>
            {L('Cancel')}
          </button>
          <button type="submit" className="btn-primary btn-sm" disabled={!title.trim() || busy}>
            {t('layer.create')}
          </button>
        </div>
      </form>
    </div>,
    document.body
  )
}
