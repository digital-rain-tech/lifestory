import type { Heads } from './shared-facts'
import { z } from 'zod'
export const MB = 1024 * 1024
export const imageLimit = 16 * MB
export const audioLimit = 12 * MB
export const uuid = z.uuid()
export const clean = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((s) => !s.includes('\0'), 'Remove null characters.')
export const name = clean(100).nonempty()
export const text = clean(12000)
export const point = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
})
export const copyTypes = ['unknown', 'original', 'scan', 'rephoto'] as const
export const copyNames = {
  unknown: 'Not sure',
  original: 'Original digital photo',
  scan: 'Scanned print',
  rephoto: 'Photo of a print',
} as const
export const itemKinds = [
  'photo',
  'clip',
  'story',
  'chapter',
  'person',
  'marker',
  'question',
] as const
export type ItemKind = (typeof itemKinds)[number]
export const memberRoles = ['organizer', 'contributor', 'viewer'] as const
export type MemberRole = (typeof memberRoles)[number]
export type Authority = 'owner' | MemberRole
export const purposes = ['family', 'workplace'] as const
export type Space = {
  id: string
  title: string
  kind: (typeof purposes)[number]
}
export type Access = {
  authority: Authority
  label: string
  member: string | null
  space: string
}
export type Member = {
  id: string
  label: string
  authority: MemberRole
  joined_at: string | null
  expires_at: string | null
}
export type Chapter = {
  id: string
  title: string
  period: string
  summary: string
}
export const editor = (role: Authority) =>
  role === 'owner' || role === 'organizer'
export const editable = (album: Album, item: Photo | Story | Clip) =>
  editor(album.access.authority) ||
  (album.kind === 'workplace' &&
    album.access.authority === 'contributor' &&
    item.mine === true)
export function roleInfo(kind: Space['kind'], role: MemberRole) {
  if (kind === 'workplace') {
    if (role === 'contributor')
      return 'See the whole album. Add, edit or delete your own photos, messages and clips. Organizers can download a copy for the person leaving.'
    if (role === 'organizer')
      return 'Edit or delete any contribution, invite contributors or viewers and download a copy of this album.'
  }
  return {
    organizer:
      'Organize this album, edit memories and invite contributors or viewers.',
    contributor:
      'Add photos, stories and recordings. Correct photo titles, dates and places throughout this album.',
    viewer: 'Read and play this album. You cannot change it.',
  }[role]
}
export const details = z.object({
  format: z.enum(copyTypes).default('unknown'),
  digitized: clean(64).default(''),
  chapter_id: uuid.nullable().default(null),
  title: clean(120).nonempty(),
  taken: clean(64),
  place: clean(120),
  caption: clean(4000),
})
export type Details = z.infer<typeof details>
export type Photo = Details & {
  heads?: Heads
  mine?: boolean
  id: string
  source: string
  width: number
  height: number
  created_at: string
}
export type Person = { id: string; name: string }
export { familyKinds, type FamilyKind, type Relationship } from './kinship'
import type { Relationship } from './kinship'
export type Clip = {
  mine?: boolean
  id: string
  title: string
  mime: string
  taken: string
  place: string
  chapter_id: string | null
  people: string[]
  created_at: string
}
export type Marker = {
  id: string
  photo_id: string
  person_id: string | null
  x: number
  y: number
  zoom?: number | null
  pinned?: boolean
  revision?: number
  excluded?: string[]
}
export type Question = {
  id: string
  photo_id: string
  marker_id: string | null
  prompt: string
  expires_at: string | null
  created_at: string
}
// The person holding the phone need not be the person heard. A typed credit
// alone never asserts a link to a tree, even when the spelling matches.
export const voiceCue = z
  .strictObject({
    at_ms: z.number().int().min(0).max(2147483646),
    speaker: clean(100),
    speaker_id: uuid.nullable(),
    subject: clean(100),
    subject_id: uuid.nullable(),
  })
  .refine(
    (c) => (c.speaker_id ? !c.speaker : !!c.speaker),
    'Choose one speaker or type their name.',
  )
  .refine(
    (c) => !c.subject_id || !c.subject,
    'Choose one subject or type their name.',
  )
export type VoiceCue = z.infer<typeof voiceCue>
export type VoiceNote = {
  version: string
  duration_ms: number | null
  cues: VoiceCue[]
}
export type Story = {
  mine?: boolean
  id: string
  photo_id: string | null
  marker_id: string | null
  question_id: string | null
  narrator: string
  body: string
  audio_mime: string | null
  voice?: VoiceNote | null
  created_at: string
}
export type Album = Space & {
  access: Access
  spaces: Space[]
  members: Member[]
  chapters: Chapter[]
  dedication: string
  photos: Photo[]
  people: Person[]
  relationships: Relationship[]
  clips: Clip[]
  markers: Marker[]
  faceReview?: {
    version: string
    undo?: {
      id: string
      marker: string
      operation: 'portrait' | 'assign' | 'reject'
    }
  }
  questions: Question[]
  stories: Story[]
}
export type Invitation = {
  title: string
  place: string
  taken: string
  prompt: string
  x: number | null
  y: number | null
  name: string | null
  album: string
  kind: 'family' | 'workplace'
  expires: string
}
export const imageTypes = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const
export const audioTypes = {
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
} as const
export const clipTypes = {
  ...audioTypes,
  'video/mp4': 'mp4',
  'video/webm': 'webm',
} as const
export const clipLimit = 16 * MB
export class InputError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}
