/** Layer changes that reach past the open document: new CVs, the base a
 *  wording is sent down to, and CVs changed from the story board. */
import { composeContent, promote, tuneFrom, withLayer } from '@/lib/layers'
import { loadAsBase, loadLayered, saveDoc } from '@/lib/storage'
import type { ContentLayer } from '@/types/layer'
import type { ResumeDocument } from '@/types/document'
import { useAppStore } from './useAppStore'
import { useResumeStore } from './useResumeStore'
import { t } from '@/i18n'
import '@/i18n/enApp'

/** Creates a CV on the base `fromId` stands on (itself, when it is one). */
export async function createTuned(
  fromId: string,
  opts: { title: string; color: string; headline?: string }
): Promise<string> {
  // The open document may hold edits its autosave has not written yet.
  const open = useResumeStore.getState()
  if (open.doc && open.dirty) await saveDoc(open.doc)
  const stored = await loadLayered(fromId)
  const base = await loadAsBase(stored?.base?.id ?? fromId)
  if (!stored || !base) throw new Error('The story to tune from is gone')
  // `loadAsBase` may just have settled the base's ids: read it from there.
  const doc = tuneFrom(stored.base ? stored.doc : base, base, opts)
  await saveDoc(doc)
  await useAppStore.getState().refreshLibrary()
  return doc.id
}

/** Sends the open CV's wording of an entry, or of one field, to its base. */
export async function sendToBase(list: string, id: string, field?: string): Promise<void> {
  const { toast, refreshLibrary } = useAppStore.getState()
  const { doc, rebase } = useResumeStore.getState()
  if (!doc?.baseId) return
  try {
    // From storage, not from the copy loaded with the CV: another tab may
    // have the base open.
    const base = await loadAsBase(doc.baseId)
    if (!base || !promote(base.content, doc.content, list, id, field)) throw new Error('nothing to send')
    base.updatedAt = Date.now()
    await saveDoc(base)
    rebase(base)
    // The steps before this were taken against a base that has moved: undoing
    // one would show text the CV no longer holds once it is opened again.
    useResumeStore.temporal.getState().clear()
    await refreshLibrary()
    toast(t('layer.promoted'), 'success')
  } catch (e) {
    console.error('Could not update the base', e)
    toast(t('layer.promoteFailed'), 'error')
  }
}

let queue: Promise<unknown> = Promise.resolve()

/** Changes a stored CV's document and layer. One at a time, so two quick
 *  clicks never write over each other. */
function changeStored(
  id: string,
  change: (doc: ResumeDocument, base: ResumeDocument | null) => ResumeDocument
): Promise<void> {
  const run = queue.then(async () => {
    const found = await loadLayered(id)
    if (!found) return
    await saveDoc({ ...change(found.doc, found.base), updatedAt: Date.now() })
    await useAppStore.getState().refreshLibrary()
  })
  queue = run.catch((e) => {
    console.error('Could not save the change', e)
    useAppStore.getState().toast(t('layer.saveFailed'), 'error')
  })
  return queue as Promise<void>
}

export function changeStoredLayer(id: string, recipe: (l: ContentLayer) => void): Promise<void> {
  return changeStored(id, (doc, base) => {
    if (!base) return doc
    const layer: ContentLayer = structuredClone(doc.layer ?? { lists: {} })
    recipe(layer)
    return withLayer({ ...doc, layer, content: composeContent(base.content, layer) }, base)
  })
}

export function renameStored(id: string, title: string): Promise<void> {
  return changeStored(id, (doc) => ({ ...doc, title }))
}
