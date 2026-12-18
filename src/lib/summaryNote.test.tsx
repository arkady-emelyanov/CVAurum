import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createDocument } from '@/data/defaults'
import { TemplateRenderer } from '@/templates/TemplateRenderer'
import { resumeToAtsText } from './atsText'
import { visibleDocument } from './atsScope'
import { noteAligns } from './summaryNote'

// Both work through the DOM; the markup passes through untouched here.
vi.mock('@/lib/sanitize', () => ({ sanitizeHtml: (html: string) => html }))
vi.mock('@/lib/pdf/hyphens', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pdf/hyphens')>()),
  noBreakCompoundsHtml: (html: string) => html,
}))

const doc = (note?: string, align?: 'center' | 'end') => {
  const d = createDocument({ sample: true })
  d.content.basics.summaryNote = note
  if (align) d.metadata.layout.sectionSettings.summary = { noteAlign: align }
  return d
}
const html = (d = doc()) => renderToStaticMarkup(<TemplateRenderer doc={d} mode="print" />)

describe('the line under the summary', () => {
  it('leaves a resume without one exactly as it printed', () => {
    expect(html(doc(''))).toBe(html(doc()))
    expect(html()).not.toContain('rm-summary-note')
  })

  it('prints under the summary, on the side chosen', () => {
    expect(html(doc('Green card holder'))).toMatch(/rm-summary-note"[^>]*>.*?Green card holder/)
    expect(html(doc('Green card holder', 'center'))).toContain('rm-summary-note note-center')
    expect(html(doc('Green card holder', 'end'))).toContain('rm-summary-note note-end')
  })

  it('stands without a summary above it', () => {
    const d = doc('Green card holder')
    d.content.basics.summary = ''
    expect(html(d)).toContain('Green card holder')
    expect(resumeToAtsText(d)).toContain('Green card holder')
  })

  it('reaches a parser after the summary, and goes when the section is hidden', () => {
    const d = doc('<strong>Green card</strong> holder')
    expect(resumeToAtsText(d).replace(/\s+/g, ' ')).toContain('Green card holder')
    d.metadata.layout.hidden = ['summary']
    expect(visibleDocument(d).content.basics.summaryNote).toBeUndefined()
  })

  it('names the sides as they look on a right-to-left page', () => {
    expect(noteAligns(false).map((a) => a.value)).toEqual(['', 'center', 'end'])
    expect(noteAligns(true).map((a) => a.value)).toEqual(['end', 'center', ''])
  })
})
