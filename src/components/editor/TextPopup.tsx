import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, MessageSquareText, X } from 'lucide-react'
import { useT } from '@/i18n'
import { useLabel } from '@/i18n/labels'
import '@/i18n/enApp'
import { itemSubtitle, itemTitle } from '@/components/layers/blockNames'
import { chatbotPrompt, entryToText, skillsToText, textToEntry, textToSkills } from '@/lib/blockText'
import { findItem, sectionLabel } from '@/lib/sections'
import { useAppStore } from '@/store/useAppStore'
import { breakUndoBurst, useResumeStore } from '@/store/useResumeStore'
import { usePopoverA11y } from '@/templates/_shared/popoverA11y'
import type { ResumeDocument } from '@/types/document'

const OPEN = 'cvaurum:open-text'

/** Opens the popup on an entry, or on all the skills at once: from the page's
 *  hover row and from the Content panel alike. */
export function openTextPopup(sectionKey: string, id: string): void {
  window.dispatchEvent(new CustomEvent(OPEN, { detail: { sectionKey, id: sectionKey === 'skills' ? '' : id } }))
}

interface Target {
  sectionKey: string
  id: string
}

/** One block's words in one box: to edit in one go, or to carry to a chatbot
 *  and paste the answer back (lib/blockText.ts). */
export function TextPopup({ doc }: { doc: ResumeDocument }) {
  const [target, setTarget] = useState<Target | null>(null)
  useEffect(() => {
    const open = (e: Event) => setTarget((e as CustomEvent<Target>).detail)
    window.addEventListener(OPEN, open)
    return () => window.removeEventListener(OPEN, open)
  }, [])
  if (!target) return null
  return <Popup key={`${target.sectionKey}/${target.id}`} target={target} doc={doc} onClose={() => setTarget(null)} />
}

function Popup({
  target: { sectionKey, id },
  doc,
  onClose,
}: {
  target: Target
  doc: ResumeDocument
  onClose: () => void
}) {
  const t = useT()
  const L = useLabel()
  const toast = useAppStore((s) => s.toast)
  const skills = sectionKey === 'skills'
  const item = skills ? null : findItem(doc.content, sectionKey, id)?.item
  const start = useMemo(
    () => (skills ? skillsToText(doc.content.skills) : item ? entryToText(sectionKey, item) : ''),
    // what the block said when the popup opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )
  const [text, setText] = useState(start)
  const [copied, setCopied] = useState<'text' | 'prompt' | null>(null)
  const dirty = text !== start
  const panel = useRef<HTMLDivElement>(null)
  // Escape or a click beside it never throws away what was typed or pasted.
  usePopoverA11y(true, () => !dirty && onClose(), panel)

  if (!skills && !item) return null
  const title = item ? itemTitle(sectionKey, item, L) : sectionLabel('skills', doc)
  const sub = item ? itemSubtitle(sectionKey, item) : ''

  const copy = async (what: 'text' | 'prompt') => {
    const about = [title, sub].filter(Boolean).join(', ')
    const out =
      what === 'text'
        ? text
        : chatbotPrompt({ kind: skills ? 'skills' : 'entry', about, text, job: doc.jobDescription })
    try {
      await navigator.clipboard.writeText(out)
      setCopied(what)
      setTimeout(() => setCopied(null), 1800)
    } catch {
      toast(t('top.clipboardBlocked'), 'error')
    }
  }

  const save = () => {
    breakUndoBurst()
    useResumeStore.getState().updateContent((c) => {
      if (skills) {
        // A group with nothing in it yet is not in the text: keep it.
        const blank = c.skills.filter((s) => !skillsToText([s]))
        c.skills = [...textToSkills(c.skills, text), ...blank]
        return
      }
      const found = findItem(c, sectionKey, id)
      if (found) Object.assign(found.item, textToEntry(sectionKey, found.item, text))
    })
    breakUndoBurst()
    onClose()
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-black/50" onClick={() => !dirty && onClose()} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="text-popup-title"
        tabIndex={-1}
        className="relative z-10 flex max-h-full w-full max-w-2xl flex-col rounded-2xl border border-border bg-surface shadow-float outline-none"
      >
        <div className="flex items-start gap-3 px-5 pb-3 pt-4">
          <div className="min-w-0 flex-1">
            <h2 id="text-popup-title" className="truncate text-base font-semibold">
              {title}
              {sub && <span className="font-normal text-muted-foreground"> · {sub}</span>}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{t(skills ? 'text.hintSkills' : 'text.hintEntry')}</p>
          </div>
          <button type="button" className="btn-icon h-8 w-8 shrink-0" onClick={onClose} aria-label={t('ui.close')}>
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 px-5">
          <textarea
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            dir="auto"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save()
            }}
            aria-label={t('text.box')}
            className="input h-[min(52vh,26rem)] w-full resize-none py-3 text-sm leading-relaxed"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 px-5 py-4">
          <button
            type="button"
            className="btn-outline btn-sm"
            onClick={() => void copy('prompt')}
            title={t('text.forChatHint')}
          >
            {copied === 'prompt' ? <Check className="h-4 w-4" /> : <MessageSquareText className="h-4 w-4" />}
            {t(copied === 'prompt' ? 'text.copied' : 'text.forChat')}
          </button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => void copy('text')}>
            {copied === 'text' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {t(copied === 'text' ? 'text.copied' : 'text.copy')}
          </button>
          <div className="ms-auto flex gap-2">
            <button type="button" className="btn-ghost btn-sm" onClick={onClose}>
              {L('Cancel')}
            </button>
            <button type="button" className="btn-primary btn-sm" onClick={save} disabled={!dirty}>
              {L('Save')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
