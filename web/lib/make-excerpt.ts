// Lazy-loaded only after the person listening asks to make a preview.
// All input is read from a local Blob. Never send it to a conversion service.
import {
  AudioSampleSink,
  BlobSource,
  Input,
  MP4,
  MP3,
  OGG,
  WAVE,
  WEBM,
} from 'mediabunny'
import { passageIssue } from './passage'

const unsupported =
  'This device couldn’t make a clip. Save a separate short copy in your recorder and choose that file. The original hasn’t been shared.'

// A fresh mono PCM file has no original metadata, cover art, edit list or
// audio packets outside the selected interval. Six minutes fit under 12 MiB.
function wave(frames: number, rate: number) {
  const data = new ArrayBuffer(44 + frames * 2)
  const header = new DataView(data)
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++)
      header.setUint8(offset + i, text.charCodeAt(i))
  }
  write(0, 'RIFF')
  header.setUint32(4, data.byteLength - 8, true)
  write(8, 'WAVEfmt ')
  header.setUint32(16, 16, true)
  header.setUint16(20, 1, true)
  header.setUint16(22, 1, true)
  header.setUint32(24, rate, true)
  header.setUint32(28, rate * 2, true)
  header.setUint16(32, 2, true)
  header.setUint16(34, 16, true)
  write(36, 'data')
  header.setUint32(40, frames * 2, true)
  return data
}

export async function makeExcerpt(
  file: File,
  start: number,
  end: number,
  signal: AbortSignal,
) {
  const issue = passageIssue(start, end, end)
  if (issue) throw new Error(issue)
  const input = new Input({
    formats: [MP4, MP3, WAVE, OGG, WEBM],
    source: new BlobSource(file, { maxCacheSize: 4 * 1024 * 1024 }),
  })
  const cancel = () => input.dispose()
  signal.addEventListener('abort', cancel, { once: true })
  try {
    signal.throwIfAborted()
    const tracks = await input.getAudioTracks()
    if (tracks.length !== 1 || (await input.getVideoTracks()).length > 0)
      throw new Error()
    const track = tracks[0]
    if (!(await track.canDecode())) throw new Error()
    const rate = await track.getSampleRate()
    const channels = await track.getNumberOfChannels()
    if (
      !Number.isInteger(rate) ||
      rate < 8000 ||
      rate > 192000 ||
      channels < 1 ||
      channels > 8
    )
      throw new Error()
    const target = Math.min(rate, 16000)
    const frames = Math.round((end - start) * target)
    const data = wave(frames, target)
    const pcm = new DataView(data, 44)
    // WebKit's MP3 decoder can shift a packet by a few milliseconds.
    // Leave silence inside both marks, plus a short ramp to avoid clicks.
    // The duration and positions of the other samples stay unchanged.
    const margin = (await track.getCodec())?.startsWith('pcm-')
      ? 0
      : Math.ceil(target / 10)
    const first = Math.ceil(start * rate)
    const last = Math.ceil(end * rate)
    let slot = -1,
      sum = 0,
      count = 0,
      written = 0
    const flush = () => {
      if (!count) return
      const distance = Math.min(slot, frames - 1 - slot) - margin
      if (distance >= 0) {
        const gain = margin ? Math.min(1, distance / (target * 0.008)) : 1
        pcm.setInt16(
          slot * 2,
          Math.round(Math.min(1, Math.max(-1, sum / count)) * 32767 * gain),
          true,
        )
      }
      written++
      sum = 0
      count = 0
    }
    // Decode a small lead-in for codecs that need it. Clip individual PCM
    // frames at both boundaries before mixing or resampling a single frame.
    const sink = new AudioSampleSink(track)
    for await (const sample of sink.samples(Math.max(0, start - 0.3), end)) {
      try {
        signal.throwIfAborted()
        if (sample.sampleRate !== rate || sample.numberOfChannels !== channels)
          throw new Error()
        const position = Math.round(sample.timestamp * rate)
        const begin = Math.max(0, first - position)
        const length = Math.min(sample.numberOfFrames, last - position) - begin
        if (length <= 0) continue
        const planes = Array.from({ length: channels }, (_, planeIndex) => {
          const plane = new Float32Array(length)
          sample.copyTo(plane, {
            format: 'f32-planar',
            planeIndex,
            frameOffset: begin,
            frameCount: length,
          })
          return plane
        })
        for (let i = 0; i < length; i++) {
          const next = Math.floor(
            ((position + begin + i - first) * target) / rate,
          )
          if (next >= frames) break
          if (next < slot) throw new Error()
          if (next !== slot) {
            flush()
            if (next - slot > target * 0.1) throw new Error()
            slot = next
          }
          for (let ch = 0; ch < channels; ch++) sum += planes[ch][i]
          count += channels
        }
      } finally {
        sample.close()
      }
    }
    flush()
    signal.throwIfAborted()
    if (written < frames * 0.98 || frames - 1 - slot > target * 0.1)
      throw new Error()
    return new File([data], 'story.wav', { type: 'audio/wav' })
  } catch {
    signal.throwIfAborted()
    throw new Error(unsupported)
  } finally {
    signal.removeEventListener('abort', cancel)
    input.dispose()
  }
}
