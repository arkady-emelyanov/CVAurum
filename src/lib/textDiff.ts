/** What changed between a base's wording and a tuned CV's, word by word. */
import { htmlToText } from '@/lib/utils'

export type DiffKind = 'same' | 'del' | 'add'
export interface DiffPart {
  kind: DiffKind
  text: string
}

/** Longest-common-subsequence walk over two lists. */
function align<T>(a: T[], b: T[]): { kind: DiffKind; value: T }[] {
  const w = b.length + 1
  const len = new Uint32Array((a.length + 1) * w)
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      len[i * w + j] = a[i] === b[j] ? len[(i + 1) * w + j + 1] + 1 : Math.max(len[(i + 1) * w + j], len[i * w + j + 1])
    }
  }
  const out: { kind: DiffKind; value: T }[] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push({ kind: 'same', value: a[i++] })
      j++
    } else if (j >= b.length || (i < a.length && len[(i + 1) * w + j] >= len[i * w + j + 1])) {
      out.push({ kind: 'del', value: a[i++] })
    } else out.push({ kind: 'add', value: b[j++] })
  }
  return out
}

const wordsOf = (s: string) => s.split(/\s+/).filter(Boolean)

/** Removed and added words, each run joined, what was removed first. */
export function diffWords(from: string, to: string): DiffPart[] {
  const parts: DiffPart[] = []
  let del: string[] = []
  let add: string[] = []
  const flush = () => {
    if (del.length) parts.push({ kind: 'del', text: del.join(' ') })
    if (add.length) parts.push({ kind: 'add', text: add.join(' ') })
    del = []
    add = []
  }
  for (const { kind, value } of align(wordsOf(from), wordsOf(to))) {
    if (kind === 'del') del.push(value)
    else if (kind === 'add') add.push(value)
    else {
      flush()
      const last = parts[parts.length - 1]
      if (last?.kind === 'same') last.text += ` ${value}`
      else parts.push({ kind: 'same', text: value })
    }
  }
  flush()
  return parts
}

/** Too little in common to read as an edit: the old line, then the new one. */
function rewritten(parts: DiffPart[]): boolean {
  const count = (kind: DiffKind) => parts.filter((p) => p.kind === kind).reduce((n, p) => n + wordsOf(p.text).length, 0)
  return count('same') < Math.max(count('del'), count('add')) / 2
}

/** The lines that differ; a line both sides have is left out. A removed line
 *  and the one put in its place are read together, as one edited line. */
export function diffLines(from: string[], to: string[]): DiffPart[][] {
  const out: DiffPart[][] = []
  let del: string[] = []
  let add: string[] = []
  const flush = () => {
    for (let i = 0; i < Math.max(del.length, add.length); i++) {
      const parts = diffWords(del[i] ?? '', add[i] ?? '')
      if (del[i] && add[i] && rewritten(parts)) {
        out.push([{ kind: 'del', text: del[i] }], [{ kind: 'add', text: add[i] }])
      } else out.push(parts)
    }
    del = []
    add = []
  }
  for (const { kind, value } of align(from, to)) {
    if (kind === 'del') del.push(value)
    else if (kind === 'add') add.push(value)
    else flush()
  }
  flush()
  return out.filter((l) => l.length)
}

/** Keeps the words around a change and cuts a long unchanged run to an
 *  ellipsis: in a summary the change is what is being looked for. */
export function trimSame(parts: DiffPart[], keep = 5): DiffPart[] {
  return parts.map((p, i) => {
    const words = wordsOf(p.text)
    if (p.kind !== 'same' || words.length <= keep * 2 + 1) return p
    const head = i === 0 ? [] : words.slice(0, keep)
    const tail = i === parts.length - 1 ? [] : words.slice(-keep)
    return { kind: 'same', text: [...head, '…', ...tail].join(' ') }
  })
}

const plain = (s: string) =>
  htmlToText(s.replace(/<br\s*\/?>|<\/(p|li|div|h\d)>/gi, ' '))
    .replace(/\s+/g, ' ')
    .trim()

/** Any stored value as the lines a person reads. Bullets, links and profiles
 *  are a line each; a short list such as keywords is one line. `image` stands
 *  for a picture. */
export function valueLines(field: string, v: unknown, image: string): string[] {
  const text = (x: unknown): string => {
    if (x === undefined || x === null) return ''
    if (typeof x === 'string') return x.startsWith('data:') ? image : plain(x)
    if (Array.isArray(x)) return x.map(text).filter(Boolean).join(' · ')
    if (typeof x === 'object') {
      return Object.entries(x)
        .filter(([k]) => k !== 'id')
        .map(([, y]) => text(y))
        .filter(Boolean)
        .join(', ')
    }
    return String(x)
  }
  const perLine = Array.isArray(v) && ['highlights', 'links', 'profiles'].includes(field)
  return (perLine ? v.map(text) : [text(v)]).filter(Boolean)
}
