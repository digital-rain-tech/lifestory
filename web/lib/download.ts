import { Zip, ZipPassThrough, strToU8 } from 'fflate'
import type { Context } from './access'
import { getAlbum, getMedia } from './read'
import { fieldNames, inQuestion } from './shared-facts'
import { voiceSummary, passages } from './voice-credits'
import { audioTypes, imageTypes, InputError } from './model'

export function byteRange(header: string | null, size: number) {
  if (!header) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(header)
  if (!match || (!match[1] && !match[2])) return false
  const start = match[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match[2]))
  const end =
    match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  if (
    start > end ||
    start >= size ||
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end)
  )
    return false
  return { start, end }
}

export async function photoArchive(
  ctx: Context,
  id: string,
  voice: (id: string) => ReturnType<typeof getMedia>,
) {
  const album = await getAlbum(ctx)
  const photo = album.photos.find((p) => p.id === id)
  if (!photo) throw new InputError('Photo not found.', 404)
  const markers = album.markers
    .filter((m) => m.photo_id === id)
    .map((m) => ({
      id: m.id,
      photo_id: m.photo_id,
      person_id: m.person_id,
      x: m.x,
      y: m.y,
      zoom: m.zoom,
      name: album.people.find((p) => p.id === m.person_id)?.name ?? null,
    }))
  const stories = album.stories.filter((s) => s.photo_id === id)
  const questions = album.questions
    .filter((q) => q.photo_id === id)
    .map((q) => ({
      id: q.id,
      marker_id: q.marker_id,
      prompt: q.prompt,
      created_at: q.created_at,
    }))
  const subject = (marker: string | null) =>
    !marker
      ? 'Whole photo'
      : markers.find((m) => m.id === marker)?.name || 'Unnamed person'
  const original = await getMedia(ctx.sql, 'original', id)
  const filename =
    'original.' + imageTypes[original.mime as keyof typeof imageTypes]
  const uncertain = inQuestion(photo).map((f) => fieldNames[f])
  const notes = [
    photo.title,
    [photo.place, photo.taken].filter(Boolean).join(' · '),
    ...(uncertain.length
      ? ['Still open for discussion — ' + uncertain.join(', ')]
      : []),
    photo.caption,
    photo.source,
    album.chapters.find((c) => c.id === photo.chapter_id)?.title || '',
    photo.format === 'scan' || photo.format === 'rephoto'
      ? [
          photo.format === 'scan' ? 'Scanned print' : 'Photo of a print',
          photo.digitized,
        ]
          .filter(Boolean)
          .join(' · ')
      : '',
    '',
    'People from left to right',
    ...markers.map((m, i) => String(i + 1) + '. ' + (m.name ?? 'Unnamed')),
    '',
    'Questions',
    ...questions.map((q) => subject(q.marker_id) + ' — ' + q.prompt),
    '',
    'Stories',
  ]
  const contents = {
    photo: {
      ...photo,
      heads: undefined,
      ...(uncertain.length ? { uncertain } : {}),
      file: filename,
      sha256: original.sha256,
    },
    chapter: album.chapters.find((c) => c.id === photo.chapter_id) ?? null,
    markers,
    questions,
    stories: [] as (Omit<(typeof stories)[number], 'voice'> & {
      passages?: ReturnType<typeof passages>
      file: string | null
      sha256: string | null
    })[],
  }
  // Pass compressed media through one file at a time. Invalid media stops the export.
  const files = async function* () {
    yield [filename, original.bytes] as const
    for (const s of stories) {
      let file = null,
        sha256 = null
      if (s.audio_mime) {
        const audio = await voice(s.id)
        file =
          'recordings/' +
          s.id +
          '.' +
          audioTypes[audio.mime as keyof typeof audioTypes]
        sha256 = audio.sha256
        yield [file, audio.bytes] as const
      }
      const { voice: info, ...entry } = s
      const summary = info ? voiceSummary(album, s) : null
      contents.stories.push({
        ...entry,
        ...(info
          ? { passages: passages(album, s), narrator: summary!.narrator }
          : {}),
        file,
        sha256,
      })
      notes.push(
        '',
        (summary?.narrator ?? s.narrator) +
          ' · ' +
          s.created_at +
          ' · ' +
          (summary ? summary.about || 'Voice story' : subject(s.marker_id)),
        questions.find((q) => q.id === s.question_id)?.prompt || '',
        summary?.body ?? s.body,
        file || '',
      )
    }
    yield ['stories.txt', strToU8(notes.join('\n'))] as const
    yield ['metadata.json', strToU8(JSON.stringify(contents, null, 2))] as const
  }
  return zipStream(files())
}

// Pass one verified file at a time to the browser. In particular, don't build
// a full-album Blob on the server or the recipient's phone.
export function zipStream(
  iterator: AsyncGenerator<readonly [string, Uint8Array]>,
) {
  let cancelled = false
  let zip: Zip
  return new ReadableStream<Uint8Array>({
    start(controller) {
      zip = new Zip((err, data, final) => {
        if (cancelled) return
        if (err) {
          controller.error(new Error('Could not export.'))
          return
        }
        if (data.length) controller.enqueue(data)
        if (final) controller.close()
      })
    },
    async pull(controller) {
      try {
        const { value, done } = await iterator.next()
        if (cancelled) return
        if (done) {
          zip.end()
          return
        }
        const entry = new ZipPassThrough(value[0])
        zip.add(entry)
        entry.push(value[1], true)
      } catch {
        zip.terminate()
        if (!cancelled)
          controller.error(
            new Error('Export failed. Check the original files.'),
          )
      }
    },
    async cancel() {
      cancelled = true
      zip.terminate()
      await iterator.return(undefined)
    },
  })
}
