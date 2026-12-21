import { parseBuffer } from 'music-metadata'
import { audioLimit, audioTypes, InputError } from './model'

export function format(bytes: Buffer): keyof typeof audioTypes | undefined {
  const magic = bytes.subarray(0, 12).toString('latin1')
  if (magic.startsWith('RIFF') && magic.endsWith('WAVE')) return 'audio/wav'
  if (magic.startsWith('OggS')) return 'audio/ogg'
  if (magic.slice(4, 8) === 'ftyp') return 'audio/mp4'
  if (bytes.length >= 4 && bytes.readUInt32BE(0) === 0x1a45dfa3)
    return 'audio/webm'
  if (
    magic.startsWith('ID3') ||
    (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
  )
    return 'audio/mpeg'
}
export async function parseAudio(file: File) {
  if (!file.size || file.size > audioLimit)
    throw new InputError('Choose a recording up to 12 MB.')
  const bytes = Buffer.from(await file.arrayBuffer())
  const mime = format(bytes)
  const invalid = new InputError(
    'Choose an audio recording in WebM, M4A, MP3, Ogg or WAV format.',
  )
  let durationMs: number | null = null
  if (!mime) throw invalid
  try {
    const { format: info } = await parseBuffer(
      bytes,
      { mimeType: mime, size: file.size },
      { skipCovers: true, duration: true },
    )
    if (
      !info.sampleRate ||
      !info.numberOfChannels ||
      info.trackInfo.some((t) => t.video) ||
      (info.duration !== undefined && info.duration <= 0)
    )
      throw invalid
    if (
      info.duration &&
      Number.isFinite(info.duration) &&
      info.duration < 2147483
    )
      durationMs = Math.max(1, Math.round(info.duration * 1000))
  } catch {
    throw invalid
  }
  return { bytes, mime, durationMs }
}
