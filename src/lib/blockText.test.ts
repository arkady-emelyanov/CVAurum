import { describe, expect, it } from 'vitest'
import { LIBRARY } from '@/data/library'
import type { Skill } from '@/types/resume'
import { chatbotPrompt, entryToText, skillsToText, textToEntry, textToSkills, toMarkdown } from './blockText'

const role = {
  id: 'w1',
  position: 'Platform Engineer',
  summary: '<p>Ran the <strong>platform</strong> team.</p>',
  highlights: [
    '<p>Moved 90 services to Kubernetes</p>',
    'Cut deploys from 40 to <em>6</em> minutes',
    'R&amp;D on C&lt;T&gt;',
  ],
}

describe('a role as text', () => {
  it('reads as a paragraph and a list', () => {
    expect(entryToText('work', role)).toBe(
      'Ran the **platform** team.\n\n- Moved 90 services to Kubernetes\n- Cut deploys from 40 to *6* minutes\n- R&D on C<T>'
    )
  })

  it('changes nothing when saved as it was, in every example resume', () => {
    expect(textToEntry('work', role, entryToText('work', role))).toEqual({})
    for (const { content: c } of LIBRARY) {
      for (const key of ['work', 'projects', 'volunteer'] as const) {
        for (const it of c[key] ?? []) expect(textToEntry(key, it, entryToText(key, it))).toEqual({})
      }
      const skills = c.skills ?? []
      const back = textToSkills(skills, skillsToText(skills))
      back.forEach((s) => expect(skills).toContain(s))
      expect(back).toHaveLength(skills.filter((s) => s.name || s.keywords?.length).length)
    }
  })

  it('touches only what was edited, and keeps the other bullets to the letter', () => {
    const text = entryToText('work', role).replace('90 services', '120 services')
    expect(textToEntry('work', role, text)).toEqual({
      highlights: ['Moved 120 services to Kubernetes', role.highlights[1], role.highlights[2]],
    })
  })

  it('takes a chatbot reply, wrapping and all', () => {
    const reply = [
      "Sure! Here's a tighter version:",
      '```markdown',
      '### Platform Engineer',
      'Owned the platform.',
      '',
      '* **Led** the move to Kubernetes',
      '  across three regions',
      '• Cut deploys to 6 minutes',
      '1. Wrote runbooks, see [docs](https://x.dev/a_(b))',
      '```',
      'Let me know if you want it shorter!',
    ].join('\n')
    expect(textToEntry('work', role, reply)).toEqual({
      summary: 'Owned the platform.',
      highlights: [
        '<strong>Led</strong> the move to Kubernetes across three regions',
        'Cut deploys to 6 minutes',
        'Wrote runbooks, see <a href="https://x.dev/a_(b)">docs</a>',
      ],
    })
  })

  it('never turns text into markup or a script link', () => {
    const { highlights } = textToEntry(
      'work',
      role,
      '- <img src=x onerror=alert(1)> [a](javascript:alert(1)) 5 * 3 * 2'
    )
    expect(highlights).toEqual(['&lt;img src=x onerror=alert(1)&gt; a 5 * 3 * 2'])
  })

  it('keeps paragraphs, line breaks and a list inside the summary', () => {
    const html = '<p>One<br>two</p><p>Three</p><ul><li>a</li><li>b</li></ul>'
    const item = { ...role, summary: html }
    expect(textToEntry('work', item, entryToText('work', item))).toEqual({})
    const { summary } = textToEntry('work', item, entryToText('work', item).replace('Three', 'Four'))
    expect(toMarkdown(summary as string)).toBe(toMarkdown(html).replace('Three', 'Four'))
  })

  it('writes a project to its own fields', () => {
    expect(textToEntry('projects', {}, 'A tool.\n- Fast')).toEqual({ description: 'A tool.', highlights: ['Fast'] })
  })
})

describe('skills as text', () => {
  const skills: Skill[] = [
    { id: 's1', name: 'Languages', level: '', rating: 4, keywords: ['Go', 'Python'] },
    { id: 's2', name: 'Cloud', level: '', keywords: ['AWS (EC2, S3)', 'Terraform'] },
  ]

  it('is a line for each group', () => {
    expect(skillsToText(skills)).toBe('- Languages: Go, Python\n- Cloud: AWS (EC2, S3), Terraform')
  })

  it('reorders, edits, renames and adds, and keeps ids and ratings', () => {
    const next = textToSkills(skills, '**Cloud:** AWS (EC2, S3), Pulumi\nLanguages: Go, Python, SQL')
    expect(next).toMatchObject([
      { id: 's2', keywords: ['AWS (EC2, S3)', 'Pulumi'] },
      { id: 's1', rating: 4, keywords: ['Go', 'Python', 'SQL'] },
    ])
    expect(textToSkills(skills, '- Coding: Go\n- Cloud: Terraform')[0]).toMatchObject({ id: 's1', name: 'Coding' })
    const added = textToSkills(skills, `${skillsToText(skills)}\n- Data: Kafka, Flink`)
    expect(added.slice(0, 2)).toEqual(skills)
    expect(added[2]).toMatchObject({ name: 'Data', keywords: ['Kafka', 'Flink'] })
    expect(added[2].id).toBeTruthy()
  })

  it('holds a skill with a comma of its own', () => {
    const odd: Skill[] = [{ id: 'x', name: 'Law', level: '', keywords: ['Mergers, EU', 'Tax'] }]
    expect(textToSkills(odd, skillsToText(odd))).toEqual(odd)
    expect(textToSkills(odd, skillsToText(odd).replace('Tax', 'VAT'))[0].keywords).toEqual(['Mergers, EU', 'VAT'])
  })
})

describe('the prompt', () => {
  it('carries the text, the rules and the job when there is one', () => {
    const p = chatbotPrompt({ kind: 'entry', about: 'Engineer, Acme', text: '- Did it', job: 'Needs Kafka' })
    for (const s of ['Engineer, Acme', '- Did it', 'Needs Kafka', 'Do not invent', 'code block']) expect(p).toContain(s)
    expect(chatbotPrompt({ kind: 'skills', about: '', text: '- A: b' })).not.toContain('Job description')
  })
})
