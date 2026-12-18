/** The optional line under the summary ("Green card holder"): a fact a reader
 *  looks for that is no sentence of the summary's. Its words are content
 *  (basics.summaryNote); where it sits is the section's style. */
import type { Label } from '@/i18n/labels'

/** Unset is the start of the line: the left, or the right on a page that
 *  reads right to left. */
export type NoteAlign = 'center' | 'end'

/** The three places by the name a reader sees them under, left to right. */
export function noteAligns(rtl: boolean): { label: Label; value: NoteAlign | '' }[] {
  const center = { label: 'Center', value: 'center' } as const
  return rtl
    ? [{ label: 'Left', value: 'end' }, center, { label: 'Right', value: '' }]
    : [{ label: 'Left', value: '' }, center, { label: 'Right', value: 'end' }]
}
