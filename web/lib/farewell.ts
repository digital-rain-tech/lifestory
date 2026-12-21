import { viewerLicense } from './viewer-license'
import { strToU8 } from 'fflate'
import { voiceSummary } from './voice-credits'
import { zipStream } from './download'
import {
  audioTypes,
  clipTypes,
  imageTypes,
  type Album,
  type Clip,
  type Photo,
  type Story,
} from './model'
import { orderChapters, timeline, together, type Moment } from './timeline'
import type { getMedia } from './read'
import { digest } from './storage'
import { renderPage, renderText, type AlbumFile } from 'lifestory-album'

export type FarewellSummary = {
  title: string
  photos: number
  messages: number
  recordings: number
  videos: number
  bytes: number
}

export function summary(album: Album, bytes: number): FarewellSummary {
  const videos = album.clips.filter((c) => c.mime.startsWith('video/')).length
  return {
    title: album.title,
    photos: album.photos.length,
    messages: album.stories.length,
    recordings:
      album.stories.filter((s) => s.audio_mime).length +
      album.clips.length -
      videos,
    videos,
    bytes,
  }
}

type Asset = { file: string; sha256: string; mime: string; bytes: number }
type Item = Photo | Clip | Story
type Reader = (
  kind: 'original' | 'voice' | 'clip',
  id: string,
) => ReturnType<typeof getMedia>

// Build a gift, never serialize the signed-in album object. It also contains
// membership labels, alternate albums, private source notes and link state.
function keepsake(album: Album, media: Map<Item, Asset>): AlbumFile {
  const people = new Map(album.people.map((p) => [p.id, p.name]))
  const tags = new Map(
    album.markers.map((m) => [m.id, m.person_id && people.get(m.person_id)]),
  )
  const prompts = new Map(album.questions.map((q) => [q.id, q.prompt]))
  const answered = new Set(album.stories.map((s) => s.question_id))
  const message = (s: Story) => ({
    narrator: s.narrator,
    body: s.body,
    created_at: s.created_at,
    about: (s.marker_id && tags.get(s.marker_id)) || null,
    ...(s.voice ? voiceSummary(album, s) : {}),
    question: (s.question_id && prompts.get(s.question_id)) || null,
    recording: media.get(s) ?? null,
  })
  const entry = (moment: Moment) => {
    const item = moment.photo ?? moment.clip
    const asset = media.get(item)!
    const common = {
      title: item.title,
      place: item.place,
      taken: item.taken,
      people: together(album, moment).map((p) => p.name),
      ...asset,
    }
    if (!moment.photo)
      return {
        ...common,
        kind: asset.mime.startsWith('audio/')
          ? ('audio' as const)
          : ('video' as const),
      }
    const p = moment.photo
    return {
      ...common,
      kind: 'photo' as const,
      caption: p.caption,
      format: p.format,
      digitized: p.digitized,
      questions: album.questions
        .filter((q) => q.photo_id === p.id)
        .map((q) => ({
          prompt: q.prompt,
          answered: answered.has(q.id),
          about: (q.marker_id && tags.get(q.marker_id)) || null,
        })),
      messages: album.stories
        .filter((s) => s.photo_id === p.id)
        .reverse()
        .map(message),
    }
  }
  const moments = timeline(album)
  const sections = orderChapters(album.chapters).map((chapter) => ({
    title: chapter.title,
    period: chapter.period,
    summary: chapter.summary,
    items: moments
      .filter((m) => (m.photo ?? m.clip).chapter_id === chapter.id)
      .map(entry),
  }))
  const unassigned = moments
    .filter((m) => !(m.photo ?? m.clip).chapter_id)
    .map(entry)
  if (unassigned.length)
    sections.push({
      title:
        album.kind === 'workplace'
          ? sections.length
            ? 'Other memories'
            : 'Team memories'
          : sections.length
            ? 'Other photos'
            : 'Photos',
      period: '',
      summary: '',
      items: unassigned,
    })
  return {
    lifestory_album: 1,
    kind: album.kind,
    exported_at: new Date().toISOString(),
    title: album.title,
    dedication: album.dedication,
    sections,
    // Deleting a workplace photo keeps other people's replies in Messages.
    messages: album.stories
      .filter((s) => !s.photo_id)
      .reverse()
      .map(message),
  }
}

export function farewellArchive(
  album: Album,
  read: Reader,
  confirm: () => Promise<void>,
) {
  async function* files() {
    const media = new Map<Item, Asset>()
    const groups = [
      ['original', 'photos', imageTypes, album.photos],
      [
        'voice',
        'recordings',
        audioTypes,
        album.stories.filter((s) => s.audio_mime),
      ],
      ['clip', 'clips', clipTypes, album.clips],
    ] as const
    for (const [kind, folder, types, items] of groups) {
      for (const [i, item] of items.entries()) {
        const { bytes, mime, sha256 } = await read(kind, item.id)
        const ext = (types as Record<string, string>)[mime]
        if (!ext) throw new Error('Unsupported album file')
        // No user text in paths. Repeated titles and names are common.
        const file = folder + '/' + String(i + 1).padStart(3, '0') + '.' + ext
        media.set(item, { file, mime, sha256, bytes: bytes.length })
        yield [file, bytes] as const
      }
    }
    await confirm()
    const book = keepsake(album, media)
    const documents = [
      ['messages.txt', strToU8(renderText(book))],
      ['album.json', strToU8(JSON.stringify(book, null, 2))],
      [
        'index.html',
        strToU8(
          renderPage(book) +
            '\n<!-- Offline viewer, MIT license. The license covers the viewer code only.\n' +
            viewerLicense +
            '-->',
        ),
      ],
    ] as const
    const sums = [
      ...Array.from(media.values(), (m) => m.sha256 + '  ' + m.file),
      ...documents.map(([file, bytes]) => digest(bytes) + '  ' + file),
    ]
    yield ['checksums.txt', strToU8(sums.join('\n') + '\n')] as const
    yield* documents
  }
  return zipStream(files())
}
