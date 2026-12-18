import { useMemo } from 'react'
import { useAppStore } from '@/store/useAppStore'
import { useResumeStore } from '@/store/useResumeStore'
import type { ResumeDocument } from '@/types/document'

/** The open document's base story and every CV tuned from it. The open one
 *  stands in as it is now, not as the library last read it. */
export function useFamily(doc: ResumeDocument): { base: ResumeDocument; tuned: ResumeDocument[] } {
  const library = useAppStore((s) => s.library)
  const stored = useResumeStore((s) => s.base)
  return useMemo(() => {
    const base = stored ?? doc
    const tuned = library
      .filter((d) => d.baseId === base.id && d.id !== doc.id)
      .concat(stored ? [doc] : [])
      .sort((a, b) => a.createdAt - b.createdAt)
    return { base, tuned }
  }, [library, stored, doc])
}
