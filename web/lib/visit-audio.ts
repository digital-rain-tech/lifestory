// Lazy-loaded. Reads recordings from local Blobs only and never decodes a whole
// visit into memory.
import {
  BlobSource,
  BufferTarget,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  Input,
  MP4,
  Mp4OutputFormat,
  OGG,
  OggOutputFormat,
  Output,
  WEBM,
  WebMOutputFormat,
  type EncodedPacket,
  type InputAudioTrack,
} from 'mediabunny'

type Copy = { data: ArrayBuffer; endMs: number }

// Copy encoded packets into a new file with a duration and a seek index.
// MediaRecorder output has neither if the recorder never got to finish.
async function copy(
  track: InputAudioTrack,
  mime: string,
  from: number,
  until: number,
): Promise<Copy | null> {
  const codec = await track.getCodec()
  const config = await track.getDecoderConfig()
  if (!codec || !config) return null
  const target = new BufferTarget()
  const output = new Output({
    target,
    format: mime.includes('mp4')
      ? new Mp4OutputFormat()
      : mime.includes('ogg')
        ? new OggOutputFormat()
        : new WebMOutputFormat(),
  })
  const source = new EncodedAudioPacketSource(codec)
  output.addAudioTrack(source)
  await output.start()
  const sink = new EncodedPacketSink(track)
  let packet: EncodedPacket | null =
    (from > 0 ? await sink.getPacket(from) : null) ??
    (await sink.getFirstPacket())
  const base = packet?.timestamp ?? 0
  let end = 0
  let first = true
  while (packet && packet.timestamp + packet.duration <= until + 0.0005) {
    // Keep positions when copying a whole part. Start a short check at zero.
    const timestamp = Math.max(0, packet.timestamp - (from > 0 ? base : 0))
    await source.add(
      packet.clone({ timestamp }),
      first ? { decoderConfig: config } : undefined,
    )
    first = false
    end = packet.timestamp + packet.duration
    // A file cut in the middle of a packet ends at the packet before it.
    packet = await sink.getNextPacket(packet).catch(() => null)
  }
  if (first) {
    await output.cancel()
    return null
  }
  await output.finalize()
  return target.buffer && { data: target.buffer, endMs: end * 1000 }
}

async function lastEnd(track: InputAudioTrack) {
  const last = await new EncodedPacketSink(track).getPacket(Infinity, {
    metadataOnly: true,
  })
  return last ? last.timestamp + last.duration : 0
}

// Decode the final seconds with the browser's own decoder. If the last packet
// is damaged, step back until something plays.
async function playableEnd(track: InputAudioTrack, mime: string) {
  const end = await lastEnd(track)
  for (let back = 0; back <= 5 && end - back > 0; back++) {
    const until = end - back
    const tail = await copy(track, mime, Math.max(0, until - 2), until)
    if (!tail) continue
    try {
      const context = new OfflineAudioContext(1, 1, 48000)
      const audio = await context.decodeAudioData(tail.data)
      if (audio.duration > 0) return tail.endMs
    } catch {}
  }
  return 0
}

async function withTrack<T>(
  blob: Blob,
  work: (track: InputAudioTrack) => Promise<T>,
) {
  const input = new Input({
    formats: [MP4, OGG, WEBM],
    source: new BlobSource(blob, { maxCacheSize: 4 * 1024 * 1024 }),
  })
  try {
    const track = await input.getPrimaryAudioTrack()
    return track && (await work(track))
  } finally {
    input.dispose()
  }
}

// Add up jumps in the recording's own timeline between two positions. A phone
// that pauses the recorder can leave one while the final seconds still play.
// One Opus or AAC packet never lasts longer than this. MP4 can store a hole as
// one very long packet, so do not trust a longer duration.
const packetMs = 130
const jumpMs = 100
async function jumps(track: InputAudioTrack, fromMs: number, endMs: number) {
  const sink = new EncodedPacketSink(track)
  const options = { metadataOnly: true }
  let packet =
    (fromMs > 0 ? await sink.getPacket(fromMs / 1000, options) : null) ??
    (await sink.getFirstPacket(options))
  // Audio can also be missing before the first packet.
  const lead = !fromMs && packet ? 1000 * packet.timestamp : 0
  let skippedMs = lead >= jumpMs ? lead : 0
  while (packet) {
    const next: EncodedPacket | null = await sink
      .getNextPacket(packet, options)
      .catch(() => null)
    if (!next || 1000 * next.timestamp >= endMs) break
    const gap =
      1000 * (next.timestamp - packet.timestamp) -
      Math.min(1000 * packet.duration, packetMs)
    if (gap >= jumpMs) skippedMs += gap
    packet = next
  }
  // The next check starts at this packet, so no jump is counted twice.
  return { skippedMs, scannedMs: packet ? 1000 * packet.timestamp : fromMs }
}

// The last position in the stored bytes that decodes, and any time skipped
// before it, counted from an earlier check's scannedMs. Null means the check
// failed, not that the audio is lost.
export const checkAudio = (blob: Blob, fromMs = 0) =>
  withTrack(blob, async (track) => {
    const end = await playableEnd(track, blob.type)
    return end
      ? { endMs: Math.floor(end), ...(await jumps(track, fromMs, end)) }
      : null
  }).catch(() => null)

// A playable, seekable copy of one recorded part.
export async function playableCopy(blob: Blob, name: string) {
  const made = await withTrack(blob, async (track) => {
    const end = await playableEnd(track, blob.type)
    return end ? copy(track, blob.type, 0, end / 1000) : null
  })
  if (!made) throw new Error('This recording can’t be opened on this device.')
  const type = blob.type.split(';')[0]
  return {
    file: new File([made.data], name + '.' + extension(type), { type }),
    endMs: Math.floor(made.endMs),
  }
}
export const extension = (type: string) =>
  type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'
