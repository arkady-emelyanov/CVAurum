import { describe, expect, it } from 'vitest'
import { diffLines, diffWords, trimSame, valueLines, type DiffPart } from './textDiff'

const show = (parts: DiffPart[]) =>
  parts.map((p) => (p.kind === 'same' ? p.text : p.kind === 'del' ? `[-${p.text}-]` : `{+${p.text}+}`)).join(' ')

describe('the wording diff', () => {
  it('marks the words that changed, in one run each', () => {
    expect(show(diffWords('Senior Software Engineer', 'Senior Data Platform Engineer'))).toBe(
      'Senior [-Software-] {+Data Platform+} Engineer'
    )
  })

  it('gives back both texts', () => {
    const a = 'Cut cost by 30% across three regions'
    const b = 'Cut infra cost by 40% across regions and teams'
    const side = (skip: string) =>
      diffWords(a, b)
        .filter((p) => p.kind !== skip)
        .map((p) => p.text)
        .join(' ')
    expect(side('add')).toBe(a)
    expect(side('del')).toBe(b)
  })

  it('leaves unchanged bullets out and reads an edited one as one line', () => {
    const base = ['Ran the on-call rota', 'Built the billing service in Go', 'Mentored two juniors']
    const own = [
      'Ran the on-call rota',
      'Built the billing platform in Go',
      'Mentored two juniors',
      'Wrote the runbooks',
    ]
    expect(diffLines(base, own).map(show)).toEqual([
      'Built the billing [-service-] {+platform+} in Go',
      '{+Wrote the runbooks+}',
    ])
  })

  it('shows a rewritten line whole, old then new', () => {
    expect(diffLines(['Shipped the Android app'], ['Ran Kafka for the company']).map(show)).toEqual([
      '[-Shipped the Android app-]',
      '{+Ran Kafka for the company+}',
    ])
  })

  it('shows a field with nothing in it on one side', () => {
    expect(diffLines([], ['Berlin']).map(show)).toEqual(['{+Berlin+}'])
    expect(diffLines(['Berlin'], []).map(show)).toEqual(['[-Berlin-]'])
  })

  it('cuts long unchanged runs, never a change', () => {
    const run = 'a b c d e f g h i j k l'
    expect(show(trimSame(diffWords(`${run} old ${run}`, `${run} new ${run}`), 2))).toBe('… k l [-old-] {+new+} a b …')
  })

  it('reads stored values as a person does', () => {
    expect(valueLines('highlights', ['<p>One</p>', '<b>Two</b>'], 'img')).toEqual(['One', 'Two'])
    expect(valueLines('keywords', ['Go', 'Kafka'], 'img')).toEqual(['Go · Kafka'])
    expect(valueLines('logo', 'data:image/png;base64,AA', 'img')).toEqual(['img'])
    expect(valueLines('location', { city: 'Berlin', region: '' }, 'img')).toEqual(['Berlin'])
    expect(valueLines('summary', undefined, 'img')).toEqual([])
  })
})
