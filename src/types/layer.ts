/** What a tuned CV says of its own, on top of its base (src/lib/layers.ts). */
import { z } from 'zod'

/** Fields with a value of their own, and fields the base fills that this CV
 *  leaves without one. */
export const FieldPatchSchema = z.object({
  set: z.record(z.unknown()).default({}),
  unset: z.array(z.string()).optional(),
})

const LayerItemSchema = z.object({ id: z.string().optional() }).passthrough()

/** One list of entries. Entries are named by id. An entry can be both hidden
 *  and edited: its wording waits for it to be brought back. */
export const ListLayerSchema = z.object({
  edit: z.record(FieldPatchSchema).optional(),
  /** wording switched off: the base's shows, and this waits (setTuned) */
  off: z.record(FieldPatchSchema).optional(),
  hide: z.array(z.string()).optional(),
  add: z.array(LayerItemSchema).optional(),
  order: z.array(z.string()).optional(),
})

export const ContentLayerSchema = z.object({
  basics: FieldPatchSchema.optional(),
  basicsOff: FieldPatchSchema.optional(),
  lists: z.record(ListLayerSchema).default({}),
})

export type FieldPatch = z.infer<typeof FieldPatchSchema>
export type ListLayer = z.infer<typeof ListLayerSchema>
export type ContentLayer = z.infer<typeof ContentLayerSchema>
