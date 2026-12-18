import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => new Map<string, unknown>())
vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async (k: string) => structuredClone(db.get(k)),
  set: async (k: string, v: unknown) => void db.set(k, structuredClone(v)),
  del: async (k: string) => void db.delete(k),
  keys: async () => [...db.keys()],
}))

import { createDocument } from '@/data/defaults'
import { ResumeContentSchema, ResumeDocumentSchema, type ResumeContent, type ResumeDocument } from '@/types/document'
import { breakUndoBurst, useResumeStore } from '@/store/useResumeStore'
import { loadAsBase, loadLayered, restoreTrashed, saveDoc, trashDoc } from './storage'
import { importFullBackup } from './backup'
import {
  BASICS,
  blocksOf,
  blockState,
  composeContent,
  composeDoc,
  diffContent,
  groupFamilies,
  layerStats,
  promote,
  revertFields,
  sameValue,
  setIncluded,
  setTuned,
  settleIds,
  tunedFields,
  tuneFrom,
} from './layers'

const content = (): ResumeContent =>
  ResumeContentSchema.parse({
    basics: { name: 'Sam Doe', label: 'Engineer', email: 'sam@example.com', summary: '<p>Base</p>' },
    work: [
      { id: 'w1', name: 'Acme', position: 'Engineer', highlights: ['a', 'b'] },
      { id: 'w2', name: 'Globex', position: 'Developer', highlights: ['c'] },
      { id: 'w3', name: 'Initech', position: 'Intern' },
    ],
    projects: [
      { id: 'p1', name: 'Kafka mirror' },
      { id: 'p2', name: 'Terraform kit' },
    ],
    custom: [
      {
        id: 'c1',
        name: 'Talks',
        items: [
          { id: 't1', name: 'KubeCon' },
          { id: 't2', name: 'Meetup' },
        ],
      },
    ],
  })
const baseDoc = (): ResumeDocument => ({
  ...createDocument({ content: content(), sample: true, title: 'Story' }),
  seeded: undefined,
})
const tuned = (base: ResumeDocument) =>
  tuneFrom(base, base, { title: 'Platform', color: '#2563eb', headline: 'Platform Engineer' })

describe('the two layers', () => {
  it('stores nothing for a CV that says nothing of its own', () => {
    expect(diffContent(content(), content())).toEqual({ lists: {} })
  })

  it('stores a reworded field and nothing else of the entry', () => {
    const own = content()
    own.work[0].position = 'Platform Engineer'
    expect(diffContent(content(), own)).toEqual({
      lists: { work: { edit: { w1: { set: { position: 'Platform Engineer' } } } } },
    })
  })

  it('composes back exactly what was taken apart, whatever was edited', () => {
    // Seeded, so a failure repeats.
    let s = 7
    const rnd = (n: number) => ((s = (s * 1103515245 + 12345) % 2147483648) >> 8) % n
    for (let round = 0; round < 400; round++) {
      const own = content() as ResumeContent
      for (let step = 0; step < 6; step++) {
        const lists = [own.work, own.projects, own.custom, own.custom[0]?.items ?? own.work] as {
          id?: string
          name?: string
        }[][]
        const list = lists[rnd(4)]
        const at = list.length ? rnd(list.length) : 0
        const op = rnd(5)
        if (op === 0 && list.length) list.splice(at, 1)
        else if (op === 1 && list.length) list.splice(rnd(list.length), 0, list.splice(at, 1)[0])
        else if (op === 2 && list.length) list[at].name = `n${round}-${step}`
        else if (op === 3)
          list.splice(at, 0, { id: `x${step}`, name: 'new', ...(list === own.custom ? { items: [] } : {}) })
        else if (op === 4) Object.assign(own.basics, { urlLabel: rnd(2) ? `l${step}` : undefined })
      }
      const back = composeContent(content(), diffContent(content(), own))
      expect(sameValue(back, own), JSON.stringify(own)).toBe(true)
    }
  })

  it('lets a change to the base through everywhere the CV said nothing', () => {
    const own = content()
    own.work[0].position = 'Platform Engineer'
    own.work.splice(1, 1)
    own.projects.reverse()
    const layer = diffContent(content(), own)
    const base = content()
    base.work[0].highlights = ['a, corrected']
    base.work.unshift({ ...base.work[2], id: 'w0', name: 'Hooli' })
    base.projects.splice(1, 0, { ...base.projects[0], id: 'p15', name: 'Flink jobs' })
    const now = composeContent(base, layer)
    expect(now.work.map((w) => w.id)).toEqual(['w0', 'w1', 'w3'])
    expect(now.work[1]).toMatchObject({ position: 'Platform Engineer', highlights: ['a, corrected'] })
    // its own order kept, the newcomer beside its neighbour in the base
    expect(now.projects.map((p) => p.id)).toEqual(['p2', 'p1', 'p15'])
  })

  it('keeps no order of its own for a CV that only added an entry', () => {
    const own = content()
    own.projects.push({ ...own.projects[0], id: 'mine' })
    expect(diffContent(content(), own).lists.projects.order).toBeUndefined()
  })

  it('never shares objects with the base', () => {
    const base = content()
    composeContent(base, { lists: {} }).work[0].name = 'changed'
    expect(base.work[0].name).toBe('Acme')
  })
})

describe('a tuned CV', () => {
  it('survives the schema it is stored and backed up through', () => {
    const doc = tuned(baseDoc())
    expect(ResumeDocumentSchema.parse(doc).layer).toEqual({
      lists: {},
      basics: { set: { label: 'Platform Engineer' } },
    })
  })

  it('lists every block with what it did to it', () => {
    const base = baseDoc()
    const doc = tuned(base)
    doc.content.work[0].position = 'SRE'
    doc.content.work.pop()
    doc.content.custom = []
    doc.layer = diffContent(base.content, doc.content)
    const blocks = blocksOf(doc, base).flatMap((l) => l.blocks)
    expect(Object.fromEntries(blocks.map((b) => [b.id, b.state]))).toEqual({
      w1: 'edited',
      w2: 'base',
      w3: 'hidden',
      p1: 'base',
      p2: 'base',
      t1: 'hidden',
      t2: 'hidden',
    })
    expect(layerStats(doc.layer)).toEqual({ edited: 2, hidden: 2, own: 0 })
  })

  it('brings back one entry of a section left out whole', () => {
    const own = { ...content(), custom: [] }
    const layer = diffContent(content(), own)
    setIncluded(layer, 'custom-c1', 't1', true)
    expect(composeContent(content(), layer).custom[0].items.map((i) => i.id)).toContain('t1')
  })

  it('takes one field back, then the rest', () => {
    const own = content()
    Object.assign(own.work[0], { position: 'SRE', location: 'Berlin' })
    const layer = diffContent(content(), own)
    revertFields(layer, 'work', 'w1', 'position')
    expect(composeContent(content(), layer).work[0]).toMatchObject({ position: 'Engineer', location: 'Berlin' })
    revertFields(layer, 'work', 'w1')
    expect(sameValue(composeContent(content(), layer), content())).toBe(true)
  })

  it('sends wording, entries and whole sections down to the base', () => {
    const own = content()
    own.work[0].position = 'SRE'
    own.projects.push({ ...own.projects[0], id: 'mine', name: 'Mine' })
    own.custom.push({ id: 'c2', name: 'Patents', items: [{ ...own.custom[0].items[0], id: 'pt' }] })
    const base = content()
    expect(promote(base, own, 'work', 'w1', 'position')).toBe(true)
    expect(promote(base, own, 'projects', 'mine')).toBe(true)
    expect(promote(base, own, 'custom-c2', 'pt')).toBe(true)
    expect(promote(base, own, 'work', 'nope')).toBe(false)
    expect(diffContent(base, own)).toEqual({ lists: {} })
  })

  it('gives twin ids their own, since a layer finds an entry by id', () => {
    const c = content()
    c.work[1].id = 'w1'
    expect(settleIds(c)).toBe(true)
    expect(new Set(c.work.map((w) => w.id)).size).toBe(3)
    expect(settleIds(c)).toBe(false)
  })

  it('groups the library into families', () => {
    const base = baseDoc()
    const doc = tuned(base)
    const orphan = { ...tuned(base), baseId: 'gone' }
    const { families, single } = groupFamilies([orphan, doc, base])
    expect(families).toEqual([{ base, tuned: [doc] }])
    expect(single).toEqual([orphan])
  })
})

describe('the open document', () => {
  const store = useResumeStore
  beforeEach(() => {
    const base = baseDoc()
    store.getState().load(tuned(base), base)
    store.temporal.getState().clear()
    breakUndoBurst()
  })

  it('turns any edit into an override, and undo takes both back', () => {
    store.getState().updateContent((c) => void (c.work[0].name = 'Acme Cloud'))
    expect(store.getState().doc!.layer!.lists.work.edit).toEqual({ w1: { set: { name: 'Acme Cloud' } } })
    store.temporal.getState().undo()
    expect(store.getState().doc!.layer!.lists).toEqual({})
    expect(store.getState().doc!.content.work[0].name).toBe('Acme')
  })

  it('keeps the wording of an entry while it is left out', () => {
    store.getState().updateContent((c) => void (c.work[0].name = 'Acme Cloud'))
    store.getState().updateLayer((l) => setIncluded(l, 'work', 'w1', false))
    expect(store.getState().doc!.content.work.map((w) => w.id)).toEqual(['w2', 'w3'])
    store.getState().updateContent((c) => void (c.basics.phone = '1'))
    store.getState().updateLayer((l) => setIncluded(l, 'work', 'w1', true))
    expect(store.getState().doc!.content.work[0]).toMatchObject({ id: 'w1', name: 'Acme Cloud' })
  })

  it('switches a wording off and on again, whatever else is edited in between', () => {
    const s = store.getState
    s().updateContent((c) => void Object.assign(c.work[0], { name: 'Acme Cloud', position: 'SRE' }))
    s().updateLayer((l) => setTuned(l, 'work', 'w1', ['name', 'position'], false))
    expect(s().doc!.content.work[0]).toMatchObject({ name: 'Acme', position: 'Engineer' })
    expect(blockState(s().doc!.layer, 'work', 'w1')).toEqual({ state: 'off', fields: ['name', 'position'] })
    s().updateContent((c) => void (c.basics.phone = '1'))
    s().updateLayer((l) => setIncluded(l, 'work', 'w1', false))
    s().updateLayer((l) => setIncluded(l, 'work', 'w1', true))
    s().updateLayer((l) => setTuned(l, 'work', 'w1', ['name', 'position'], true))
    expect(s().doc!.content.work[0]).toMatchObject({ name: 'Acme Cloud', position: 'SRE' })
    expect(s().doc!.layer!.lists.work.off).toBeUndefined()
  })

  it('switches the headline without touching the rest of the details', () => {
    const s = store.getState
    s().updateContent((c) => void (c.basics.summary = 'Mine'))
    s().updateLayer((l) => setTuned(l, BASICS, '', ['label'], false))
    expect(s().doc!.content.basics).toMatchObject({ label: 'Engineer', summary: 'Mine' })
    expect(tunedFields(s().doc!.layer, BASICS, '')).toEqual({ fields: ['summary', 'label'], on: true })
    expect(ResumeDocumentSchema.parse(s().doc).layer!.basicsOff).toEqual({ set: { label: 'Platform Engineer' } })
    s().updateLayer((l) => setTuned(l, BASICS, '', ['label'], true))
    expect(s().doc!.content.basics.label).toBe('Platform Engineer')
  })

  it('takes back a wording that is switched off', () => {
    const s = store.getState
    s().updateContent((c) => void (c.work[0].name = 'Acme Cloud'))
    s().updateLayer((l) => setTuned(l, 'work', 'w1', ['name'], false))
    s().updateLayer((l) => revertFields(l, 'work', 'w1'))
    expect(s().doc!.layer!.lists).toEqual({})
  })

  it('cuts loose a CV edited after its base is gone, words intact', () => {
    const doc = store.getState().doc!
    store.getState().load(doc, null)
    store.getState().setTitle('On its own')
    expect(store.getState().doc!.baseId).toBeUndefined()
    expect(store.getState().doc!.content).toEqual(doc.content)
  })
})

describe('stored layers', () => {
  beforeEach(() => db.clear())

  it('reads a tuned CV through the base as it now stands', async () => {
    const base = baseDoc()
    const doc = tuned(base)
    await saveDoc(doc)
    base.content.work[1].name = 'Globex GmbH'
    await saveDoc(base)
    const found = (await loadLayered(doc.id))!
    expect(found.doc.content.work[1].name).toBe('Globex GmbH')
    expect(found.doc.content.basics.label).toBe('Platform Engineer')
  })

  it('leaves tuned CVs reading as they did when their base is deleted', async () => {
    const base = baseDoc()
    const doc = tuned(base)
    await saveDoc(doc)
    base.content.work[1].name = 'Globex GmbH'
    await saveDoc(base)
    await trashDoc(base.id)
    expect((await loadLayered(doc.id))!.base).toBeNull()
    expect((await loadLayered(doc.id))!.doc.content.work[1].name).toBe('Globex GmbH')
    // and follow it again once it is back
    await restoreTrashed(base.id)
    expect((await loadLayered(doc.id))!.base!.id).toBe(base.id)
  })

  it('forgets a personal detail this version has no field for', async () => {
    const base = baseDoc()
    const doc = tuned(base)
    Object.assign(doc.layer!.basics!.set, { gone: 'x' })
    await saveDoc(base)
    await saveDoc(doc)
    const read = (await loadLayered(doc.id))!.doc
    expect(tunedFields(read.layer, BASICS, '').fields).toEqual(['label'])
    expect(read.content.basics).not.toHaveProperty('gone')
  })

  it('stores the ids a base is missing', async () => {
    const base = baseDoc()
    delete base.content.work[0].id
    await saveDoc(base)
    const id = (await loadAsBase(base.id))!.content.work[0].id
    expect(id).toBeTruthy()
    expect((await loadAsBase(base.id))!.content.work[0].id).toBe(id)
  })

  it('restores a family beside the one already here, still joined', async () => {
    const base = baseDoc()
    const doc = tuned(base)
    doc.content.work[0].position = 'SRE'
    doc.layer = diffContent(base.content, doc.content)
    doc.layer.lists.projects = { hide: ['p1'], edit: { p1: { set: { logo: 'https://evil.example/x.png' } } } }
    doc.content = composeDoc(doc, base).content
    await saveDoc(base)
    await saveDoc(doc)
    const file = {
      text: async () => JSON.stringify({ app: 'cvaurum', kind: 'full-backup', schemaVersion: 1, resumes: [doc, base] }),
    }
    await importFullBackup(file as File)
    const all = [...db.entries()].filter(([k]) => k.startsWith('doc:')).map(([, v]) => v as ResumeDocument)
    expect(all).toHaveLength(4)
    const newBase = all.find((d) => !d.baseId && d.id !== base.id)!
    const newDoc = all.find((d) => d.baseId === newBase.id)!
    expect(newDoc.layer!.lists.work.edit!.w1.set).toEqual({ position: 'SRE' })
    expect(JSON.stringify(newDoc)).not.toContain('evil.example')
  })
})
