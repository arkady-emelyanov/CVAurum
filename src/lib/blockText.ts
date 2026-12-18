/**
 * One block as plain Markdown, and back: what the text popup edits, and what
 * goes to a chatbot and returns (components/editor/TextPopup.tsx).
 *
 * An entry is its role summary as paragraphs, then its achievements as "- "
 * lines. Skills are a line for each group: "- Cloud: AWS, Terraform". Titles,
 * companies and dates are not in the text at all, so nothing pasted back can
 * change them. Whatever reads the same as before keeps its stored value to the
 * letter, so saving untouched text changes nothing.
 */
import { safeHref, uid } from '@/lib/utils'
import type { Skill } from '@/types/resume'

type Item = Record<string, unknown>

/** Where each kind of entry keeps its paragraphs and its bullets. */
const FIELDS: Record<string, { body: string; bullets: string }> = {
  work: { body: 'summary', bullets: 'highlights' },
  volunteer: { body: 'summary', bullets: 'highlights' },
  projects: { body: 'description', bullets: 'highlights' },
  custom: { body: 'summary', bullets: 'highlights' },
}
const fieldsOf = (sectionKey: string) => FIELDS[sectionKey.startsWith('custom-') ? 'custom' : sectionKey]

/** Whether a section's blocks can be edited as text. */
export const hasBlockText = (sectionKey: string): boolean => sectionKey === 'skills' || !!fieldsOf(sectionKey)

/* ------------------------------------------------------------- inline marks */

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const decode = (s: string) =>
  s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (m, dec, hex, name) =>
    name ? (ENTITY[name.toLowerCase()] ?? m) : String.fromCodePoint(parseInt(dec ?? hex, dec ? 10 : 16))
  )
const MARK: Record<string, string> = { strong: '**', b: '**', em: '*', i: '*', s: '~~', strike: '~~' }

/** Stored rich text as Markdown. No DOM, so it runs anywhere. */
export function toMarkdown(html: string): string {
  const hrefs: string[] = []
  const out = html.replace(/<(\/?)([a-z0-9]+)([^>]*)>|[^<]+|</gi, (m, close, tag, attrs) => {
    if (!tag) return decode(m).replace(/\s+/g, ' ').replace(/[\\*]/g, '\\$&')
    const name = tag.toLowerCase()
    if (MARK[name]) return MARK[name]
    if (name === 'a') {
      if (!close) {
        hrefs.push(decode(/href="([^"]*)"/i.exec(attrs)?.[1] ?? ''))
        return '['
      }
      return `](${hrefs.pop() ?? ''})`
    }
    if (name === 'br') return '\n'
    if (name === 'li') return close ? '' : '\n+ '
    return close && /^(p|div|ul|ol)$/.test(name) ? '\n\n' : ''
  })
  return out
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** One line of Markdown as the rich text the editor stores. */
function inline(md: string): string {
  const kept: string[] = []
  return md
    .replace(/\\([\\*_`~])/g, (_m, c) => `\u0000${kept.push(c) - 1}\u0000`)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*)\)/g, (_m, text, url) => {
      const href = safeHref(decode(url))
      return href ? `<a href="${href.replace(/"/g, '%22').replace(/&/g, '&amp;')}">${text}</a>` : text
    })
    .replace(/\*\*(?=\S)(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*(?=[^\s*])([^*]*[^\s*])\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/~~(?=\S)(.+?)~~/g, '<s>$1</s>')
    .replace(/\u0000(\d+)\u0000/g, (_m, i) => kept[Number(i)])
}

/** Paragraphs, and a list inside them ("+ " lines), as rich text. */
function blocks(lines: string[]): string {
  const paras = lines
    .join('\n')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
  const html = paras.map((p) => {
    const rows = p.split('\n')
    if (!rows.some((r) => r.startsWith('+ '))) return rows.map(inline).join('<br>')
    const before = rows.filter((r) => !r.startsWith('+ ')).map(inline)
    const items = rows.filter((r) => r.startsWith('+ ')).map((r) => `<li>${inline(r.slice(2))}</li>`)
    return `${before.length ? `<p>${before.join('<br>')}</p>` : ''}<ul>${items.join('')}</ul>`
  })
  if (html.length === 1) return html[0]
  return html.map((h) => (h.startsWith('<p>') || h.startsWith('<ul>') ? h : `<p>${h}</p>`)).join('')
}

/** What was pasted, without what a chatbot wraps it in: only the inside of a
 *  code block when there is one, no headings, no rules. */
function clean(text: string): string[] {
  const t = text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ')
  const fences = [...t.matchAll(/^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```/gm)].map((m) => m[1])
  return (fences.sort((a, b) => b.length - a.length)[0] ?? t)
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => !/^\s*(#{1,6}\s|```|-{3,}\s*$|\*{3,}\s*$)/.test(l))
}

const BULLET = /^\s*(?:[-*•–‣▪●]|\d{1,2}[.)])\s+/

/* ------------------------------------------------------------------ entries */

export function entryToText(sectionKey: string, item: Item): string {
  const f = fieldsOf(sectionKey)
  if (!f) return ''
  const body = toMarkdown(String(item[f.body] ?? ''))
  const bullets = ((item[f.bullets] as string[] | undefined) ?? [])
    .map((b) => toMarkdown(b).replace(/\s*\n\s*/g, ' '))
    .filter(Boolean)
  return [body, bullets.map((b) => `- ${b}`).join('\n')].filter(Boolean).join('\n\n')
}

/** The fields the text changes, with their new values; none when it says the
 *  same as the entry already does. */
export function textToEntry(sectionKey: string, item: Item, text: string): Item {
  const f = fieldsOf(sectionKey)
  if (!f) return {}
  const body: string[] = []
  const bullets: string[] = []
  let open = false // a wrapped line still belongs to the bullet above it
  for (const line of clean(text)) {
    if (BULLET.test(line)) {
      bullets.push(line.replace(BULLET, '').trim())
      open = true
    } else if (!line.trim()) {
      open = false
      if (!bullets.length) body.push('')
    } else if (open) bullets[bullets.length - 1] += ` ${line.trim()}`
    else {
      // A paragraph is the summary wherever it stands, above or below.
      if (bullets.length) body.push('')
      body.push(line.trim())
    }
  }
  const out: Item = {}
  const oldBody = String(item[f.body] ?? '')
  const nextBody = blocks(body)
  if (toMarkdown(nextBody) !== toMarkdown(oldBody)) out[f.body] = nextBody

  const oldBullets = (item[f.bullets] as string[] | undefined) ?? []
  const flat = (b: string) => toMarkdown(b).replace(/\s*\n\s*/g, ' ')
  const stored = new Map(oldBullets.map((b) => [flat(b), b]))
  const next = bullets.filter(Boolean).map((b) => stored.get(flat(inline(b))) ?? inline(b))
  if (next.map(flat).join('\n') !== oldBullets.map(flat).filter(Boolean).join('\n')) out[f.bullets] = next
  return out
}

/* ------------------------------------------------------------------- skills */

/** Splits at commas (or semicolons), but not inside brackets: "AWS (EC2, S3)"
 *  is one skill. */
function splitList(s: string): string[] {
  const at = s.includes(';') ? ';' : ','
  const out = ['']
  let depth = 0
  for (const c of s) {
    if (c === '(' || c === '[') depth++
    if (c === ')' || c === ']') depth = Math.max(0, depth - 1)
    if (c === at && !depth) out.push('')
    else out[out.length - 1] += c
  }
  return [...new Set(out.map((x) => x.trim().replace(/\.$/, '')).filter(Boolean))]
}

function joinList(words: string[]): string {
  // A skill with a comma of its own needs the other mark between skills.
  return words.some((w) => splitList(w).length > 1) ? `${words.join('; ')};` : words.join(', ')
}

const skillLine = (s: Skill) => {
  const words = joinList((s.keywords ?? []).filter((k) => k.trim()))
  if (!s.name?.trim()) return words
  return words ? `${s.name.trim()}: ${words}` : s.name.trim()
}

export const skillsToText = (skills: Skill[]): string =>
  skills
    .map(skillLine)
    .filter(Boolean)
    .map((l) => `- ${l}`)
    .join('\n')

const same = (a?: string, b?: string) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase()

/** The skill groups the text lists, in its order. A group that keeps its name,
 *  or its place under a new name, stays the group it was, rating and all. */
export function textToSkills(skills: Skill[], text: string): Skill[] {
  const rows = clean(text)
    .map((l) =>
      l
        .replace(BULLET, '')
        .replace(/\*\*|__/g, '')
        .trim()
    )
    .filter(Boolean)
    .map((l) => {
      const m = /^([^:]{1,60}):\s*(.*)$/.exec(l)
      if (m) return { name: m[1].trim(), keywords: splitList(m[2]) }
      const words = splitList(l)
      return words.length > 1 ? { name: '', keywords: words } : { name: l, keywords: [] }
    })
  const left = skills.filter((s) => skillLine(s))
  const take = (i: number) => (i < 0 ? undefined : left.splice(i, 1)[0])
  const found = rows.map((r) => take(left.findIndex((s) => same(s.name, r.name))))
  // Renamed: the same number of groups, so what is left over pairs in order.
  const renamed = found.filter((f) => !f).length === left.length
  return rows.map((r, i) => {
    const was = found[i] ?? (renamed ? left.shift() : undefined)
    if (was && skillLine(was) === skillLine({ ...was, ...r })) return was
    return was ? { ...was, ...r } : { id: uid(), level: '', ...r }
  })
}

/* ------------------------------------------------------------------- prompt */

/** The text with what a chatbot has to be told to hand it back usable. */
export function chatbotPrompt(opts: { kind: 'entry' | 'skills'; about: string; text: string; job?: string }): string {
  const job = opts.job?.trim()
  const rules =
    opts.kind === 'skills'
      ? ['Keep one line for each group, as "- Group: skill, skill, skill". You may reorder, regroup and drop skills.']
      : ['Keep the same shape: a short paragraph for the role summary, then one "- " line for each achievement.']
  return [
    opts.kind === 'skills' ? 'Improve the skills section of my CV.' : `Improve this part of my CV: ${opts.about}.`,
    job ? 'Tailor it to the job description below.' : 'Make it tighter, clearer and more specific.',
    '',
    ...rules.map((r) => `- ${r}`),
    '- Use only facts, numbers and tools that are already in my text. Do not invent any.',
    '- Reply with the new text in one code block and nothing else.',
    '',
    ...(job ? ['Job description:', job, ''] : []),
    'My text:',
    opts.text,
  ].join('\n')
}
