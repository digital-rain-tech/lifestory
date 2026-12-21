import { z } from 'zod'
import {
  name,
  clean,
  details,
  point,
  uuid,
  text,
  familyKinds,
  voiceCue,
  purposes,
  memberRoles,
  itemKinds,
} from './model'
import { fields, fieldLimit } from './shared-facts'
import { draftSchema } from './tree-draft'

const photo = { photo: uuid }
const target = { ...photo, marker: uuid.nullable() }
const revision = z.number().int().nonnegative().optional()
const correction = z
  .strictObject({
    field: z.enum(fields),
    base: z.number().int().min(0).max(2147483646),
    kind: z.enum(['change', 'alternative', 'merge', 'undo']),
    value: clean(120),
  })
  .refine(
    ({ field, value }) =>
      value.length <= fieldLimit(field) &&
      (field !== 'title' || value.length > 0),
  )
const copy = details
  .pick({ format: true, digitized: true, caption: true })
  .strict()
const decision = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('portrait'), marker: uuid }),
  z.strictObject({
    kind: z.literal('assign'),
    marker: uuid,
    person: uuid.nullable(),
  }),
  z.strictObject({ kind: z.literal('reject'), marker: uuid, person: uuid }),
  z.strictObject({ kind: z.literal('undo'), id: uuid }),
])
export type FaceDecision = z.infer<typeof decision>
const chapterFields = {
  title: clean(120).nonempty(),
  period: clean(64),
  summary: clean(2000),
}
const albumFields = { title: name, dedication: clean(600) }
const clip = {
  taken: clean(64).default(''),
  place: clean(120).default(''),
  chapter_id: uuid.nullable().default(null),
  title: clean(120).nonempty(),
  people: z
    .array(uuid)
    .max(50)
    .refine((ids) => new Set(ids).size === ids.length),
}
export const answer = z.object({ narrator: name, body: text })
export const action = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('newAlbum'),
    kind: z.enum(purposes),
    ...albumFields,
  }),
  z.object({ type: z.literal('describe'), ...albumFields }),
  z.object({
    type: z.literal('invite'),
    label: name,
    authority: z.enum(memberRoles),
  }),
  z.object({ type: z.literal('delete'), item: z.enum(itemKinds), id: uuid }),
  z.object({
    type: z.literal('editQuestion'),
    question: uuid,
    prompt: clean(500).nonempty(),
  }),
  z.object({ type: z.literal('revoke'), member: uuid }),
  z.object({
    type: z.literal('chapter'),
    chapter: uuid.nullable(),
    ...chapterFields,
  }),
  z.object({ type: z.literal('add'), details }),
  z.object({ type: z.literal('edit'), ...photo, details }),
  z
    .strictObject({
      type: z.literal('facts'),
      ...photo,
      edits: z
        .array(correction)
        .max(fields.length)
        .refine(
          (edits) => new Set(edits.map((e) => e.field)).size === edits.length,
        ),
      // Only the full editor sends changes to the source or its caption.
      copy: z.strictObject({ before: copy, after: copy }).optional(),
    })
    .refine((data) => data.edits.length > 0 || !!data.copy),
  z.object({
    type: z.literal('tag'),
    ...target,
    revision,
    point,
    zoom: z.number().min(1).max(14).optional(),
    name: clean(100),
  }),
  z.object({ type: z.literal('remove'), ...photo, marker: uuid, revision }),
  z.strictObject({
    type: z.literal('face'),
    decision,
    version: z.string().regex(/^[0-9a-f]{64}$/),
  }),
  z.object({ type: z.literal('rename'), person: uuid, name }),
  z.object({ type: z.literal('person'), name }),
  z.object({
    type: z.literal('connect'),
    person: uuid,
    relative: z.union([z.strictObject({ id: uuid }), z.strictObject({ name })]),
    role: z.enum([...familyKinds, 'child']),
  }),
  z.object({ type: z.literal('disconnect'), relationship: uuid }),
  z.object({
    type: z.literal('importTree'),
    draft: draftSchema,
    matches: z.array(z.object({ name, id: uuid.nullable() })).max(80),
  }),
  z.object({ type: z.literal('clip'), ...clip }),
  z.object({ type: z.literal('editClip'), clip: uuid, ...clip }),
  z.object({
    type: z.literal('ask'),
    ...target,
    prompt: clean(500).nonempty(),
  }),
  z.object({ type: z.literal('link'), question: uuid, share: z.boolean() }),
  answer.extend({
    type: z.literal('story'),
    ...target,
    question: uuid.nullable(),
  }),
  answer.extend({ type: z.literal('amend'), story: uuid }),
  answer.extend({ type: z.literal('voice'), subject: clean(100) }).strict(),
  z.strictObject({
    type: z.literal('credits'),
    body: text.optional(),
    story: uuid,
    version: uuid,
    photo: uuid.nullable(),
    cues: z
      .array(voiceCue)
      .min(1)
      .max(250)
      .refine(
        (cues) =>
          cues.every((c, i) =>
            i === 0 ? c.at_ms === 0 : c.at_ms > cues[i - 1].at_ms,
          ),
        'Start at zero and put each speaker change in time order.',
      ),
  }),
  // A workplace message that is not attached to a photo.
  answer.extend({ type: z.literal('message') }),
])
export type Action = z.infer<typeof action>
export type Answer = z.infer<typeof answer>
export type Result = {
  id?: string
  duplicate?: boolean
  conflict?: boolean
  token?: string
  cleanupPending?: boolean
}
