import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  BlobSource,
  BufferTarget,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  Input,
  Output,
  WEBM,
  WebMOutputFormat,
} from 'mediabunny'
import { checkAudio } from '../lib/visit-audio'
import { missingTime } from '../lib/visit-recorder'
import { keeperOf } from '../lib/visit-drafts'

test('a late delivery is not reported as missing audio, a paused recorder is', () => {
  const late = missingTime()
  assert.equal(late(15000, 14900), 0)
  assert.equal(late(35000, 30000), 0) // One slow part.
  assert.equal(late(45000, 44900), 0) // It caught up.
  const paused = missingTime()
  assert.equal(paused(15000, 14900), 0)
  assert.equal(paused(75000, 30000), 0)
  assert.equal(paused(90000, 45000), 45000)
  assert.equal(paused(105000, 60000), 45000)
  // Clock drift over an hour stays below the threshold.
  const drift = missingTime()
  for (let t = 1; t <= 240; t++)
    assert.equal(drift(t * 15000, t * 15000 * 0.9995), 0)
  // Nothing more can arrive after stopping.
  assert.equal(missingTime()(60000, 20000, true), 40000)
})

test('drafts belong to a server member ID, never a display name', () => {
  assert.deepEqual(keeperOf({ id: 'a', access: { member: 'm' } }), {
    album: 'a',
    actor: 'm',
  })
  assert.equal(keeperOf({ id: 'a', access: { member: null } }).actor, 'owner')
})

// The fixture with some audio removed. Its timeline keeps the hole.
async function withHole(from: number, to: number) {
  const { mime, parts } = JSON.parse(
    await readFile('tests/fixtures/interrupted-visit.json', 'utf8'),
  ) as { mime: string; parts: string[] }
  const whole = new Blob(
    parts.map((p) => Buffer.from(p, 'base64')),
    { type: mime },
  )
  const input = new Input({ formats: [WEBM], source: new BlobSource(whole) })
  const track = (await input.getPrimaryAudioTrack())!
  const target = new BufferTarget()
  const output = new Output({ target, format: new WebMOutputFormat() })
  const source = new EncodedAudioPacketSource((await track.getCodec())!)
  output.addAudioTrack(source)
  await output.start()
  const decoderConfig = (await track.getDecoderConfig())!
  for await (const p of new EncodedPacketSink(track).packets())
    if (p.timestamp < from || p.timestamp >= to)
      await source.add(p, { decoderConfig })
  await output.finalize()
  return { whole, cut: new Blob([target.buffer!], { type: mime }) }
}

test('a hole is measured once, however often the recording is checked', async (t) => {
  // Node has no audio decoder. Accept every tail; the browser tests decode.
  const world = globalThis as Record<string, unknown>
  world.OfflineAudioContext = class {
    decodeAudioData = async () => ({ duration: 1 })
  }
  t.after(() => delete world.OfflineAudioContext)
  const { whole, cut } = await withHole(3, 6)
  assert.equal((await checkAudio(whole))!.skippedMs, 0)
  const first = (await checkAudio(cut))!
  assert.ok(Math.abs(first.skippedMs - 3000) < 100, String(first.skippedMs))
  assert.equal((await checkAudio(cut, first.scannedMs))!.skippedMs, 0)
  const late = (await checkAudio((await withHole(0, 2)).cut))!
  assert.ok(Math.abs(late.skippedMs - 2000) < 100, String(late.skippedMs))
  const short = (await checkAudio((await withHole(3, 3.9)).cut))!
  assert.ok(Math.abs(short.skippedMs - 900) < 100, String(short.skippedMs))
})
