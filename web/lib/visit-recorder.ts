import {
  appendPart,
  beginSegment,
  holdVisit,
  readSegment,
  updateSegment,
  type Keeper,
  type StopReason,
} from './visit-drafts'

export const visitLimitMs = 2 * 60 * 60 * 1000
export const bitsPerSecond = 64000
const partMs = 2000
const mutedMs = 2000
const silentRecorderMs = 15000

export const recordingType = () =>
  [
    'audio/webm;codecs=opus',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/webm',
  ].find((t) => MediaRecorder.isTypeSupported(t))

export type Progress = {
  state: 'recording' | 'stopping' | 'stopped'
  elapsedMs: number
  saved: boolean
  verifiedMs: number
  missingMs: number
  reason: StopReason | null
}

// Compare the clock with the audio in two consecutive checks. A single slow
// delivery looks like missing time once. A paused recorder still does the
// second time. Small differences are ordinary clock drift.
export function missingTime() {
  let previous = 0
  let missing = 0
  // Nothing is still on its way once recording has stopped.
  return (clockMs: number, audioMs: number, final = false) => {
    const gap = Math.max(0, clockMs - audioMs)
    const both = final ? gap : Math.min(gap, previous)
    previous = gap
    if (both - missing > 3000) missing = both
    return Math.round(missing)
  }
}

// Less than half a second is not worth a warning.
export const worthReporting = (ms: number) => (ms < 500 ? 0 : Math.round(ms))

// Recording is independent of the screen that started it. If the album closes
// because access ended, stop() still saves the final part.
export async function startVisit(
  keeper: Keeper,
  stream: MediaStream,
  onChange: (p: Progress) => void,
  { visitId, signal }: { visitId?: string; signal: AbortSignal },
) {
  const track = stream.getAudioTracks()[0]
  const stopTracks = () => stream.getTracks().forEach((t) => t.stop())
  // Closing the panel turns the microphone off at once, even during setup.
  signal.addEventListener('abort', stopTracks, { once: true })
  let device: MediaRecorder
  let release = async () => {}
  let segment: string
  const visit = visitId ?? crypto.randomUUID()
  try {
    const mimeType = recordingType()
    device = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      audioBitsPerSecond: bitsPerSecond,
    })
    // Another tab may hold the lock for a moment while it lists this visit.
    const hold = async (tries: number): Promise<() => Promise<void>> =>
      holdVisit(visit).catch(async (e) => {
        if (!tries) throw e
        await new Promise((r) => setTimeout(r, 200))
        return hold(tries - 1)
      })
    release = await hold(3)
    signal.throwIfAborted()
    segment = await beginSegment(
      keeper,
      device.mimeType || mimeType || 'audio/webm',
      visit,
      Boolean(visitId),
    )
  } catch (e) {
    await release().catch(() => {})
    signal.removeEventListener('abort', stopTracks)
    stopTracks()
    throw e
  }
  const update = (change: Parameters<typeof updateSegment>[3]) =>
    updateSegment(keeper, visit, segment, change)
  if (signal.aborted) {
    await update({ state: 'interrupted', reason: 'closed' }).catch(() => {})
    await release().catch(() => {})
    signal.throwIfAborted()
  }
  signal.removeEventListener('abort', stopTracks)
  const began = Date.now()
  const progress: Progress = {
    state: 'recording',
    elapsedMs: 0,
    saved: false,
    verifiedMs: 0,
    missingMs: 0,
    reason: null,
  }
  const emit = () => onChange({ ...progress })
  const missing = missingTime()

  let seq = 0
  let stoppedClock = 0
  let skippedMs = 0
  let scannedMs = 0
  let lastPart = false // Did audio arrive after asking the recorder to stop?
  let mutedAt = 0
  let quietMs = 0
  let savedClock = 0 // When the most recent stored part arrived.
  let writing = Promise.resolve()
  let writeFailed = false
  let heard = Date.now()
  let muteTimer = 0
  let checkTimer = 0
  let checking = Promise.resolve()
  let wake: WakeLockSentinel | null = null
  let finished = () => {}
  const done = new Promise<void>((resolve) => {
    finished = resolve
  })

  async function check(final = false) {
    const clock = final ? stoppedClock : savedClock
    if (!seq) return false
    const { checkAudio } = await import('./visit-audio')
    const found = await checkAudio(
      await readSegment(keeper, visit, segment),
      scannedMs,
    )
    // A failed check says nothing new. Keep the last result.
    if (!found) return false
    const ms = found.endMs
    skippedMs += found.skippedMs
    scannedMs = found.scannedMs
    progress.verifiedMs = ms
    // The clock, the recording's own timeline and the microphone each reveal
    // different losses, so they add up. Without a last part, everything after
    // the verified audio is lost, even when that is only a second or two.
    const tail = final && !lastPart ? clock - ms : 0
    progress.missingMs = worthReporting(
      Math.max(missing(clock, ms, final), tail < 1000 ? 0 : tail) +
        skippedMs +
        quietMs,
    )
    await update({
      verifiedMs: ms,
      missingMs: progress.missingMs,
    })
    emit()
    return true
  }
  // Long recordings take longer to read back. Keep the checks a small share of
  // the time so the phone can spend its battery on recording.
  function schedule(delay: number) {
    checkTimer = window.setTimeout(() => {
      const from = performance.now()
      checking = check()
        .catch(() => false)
        .then(() => {
          if (progress.state === 'recording')
            schedule(Math.max(15000, 30 * (performance.now() - from)))
        })
    }, delay)
  }

  const keepAwake = async () => {
    if (progress.state !== 'recording' || document.hidden) return
    wake = await navigator.wakeLock?.request('screen').catch(() => null)
    if (progress.state !== 'recording') void wake?.release()
  }
  const returned = () => {
    if (!document.hidden) void keepAwake()
  }

  function stop(reason: StopReason | null = null) {
    if (progress.state !== 'recording') return done
    progress.state = 'stopping'
    progress.reason = reason
    stoppedClock = Date.now() - began
    if (mutedAt) quietMs += Date.now() - mutedAt
    mutedAt = 0
    emit()
    clearInterval(ticker)
    clearTimeout(checkTimer)
    clearTimeout(muteTimer)
    document.removeEventListener('visibilitychange', returned)
    void wake?.release().catch(() => {})
    const ended = new Promise<boolean>((resolve) => {
      device.onstop = () => resolve(true)
      // Some phones never deliver the last part after an interruption.
      setTimeout(() => resolve(false), 3000)
      // Already stopping by itself. The last part may still be queued.
      if (device.state === 'inactive') setTimeout(() => resolve(true), 500)
      else device.stop()
    })
    stopTracks()
    void ended
      .then(async (complete) => {
        device.ondataavailable = null
        if (!complete) progress.reason ??= 'microphone'
        await writing
        await checking
        if (writeFailed) progress.reason = 'storage'
        const checked = await check(true).catch(() => false)
        const interrupted = progress.reason && progress.reason !== 'limit'
        const close = () =>
          update({
            state: interrupted ? 'interrupted' : 'complete',
            reason: progress.reason,
            checked,
            missingMs: progress.missingMs,
          })
        // If this fails twice, say so. The next visit finds the saved parts.
        await close()
          .catch(async () => {
            await new Promise((r) => setTimeout(r, 500))
            await close()
          })
          .catch(() => {
            progress.reason = 'storage'
          })
      })
      .finally(async () => {
        await release().catch(() => {})
        progress.state = 'stopped'
        emit()
        finished()
      })
    return done
  }

  device.ondataavailable = ({ data }) => {
    // An earlier part can still be queued. Only the final event counts.
    if (progress.state === 'stopping') lastPart = data.size > 0
    if (!data.size || writeFailed) return
    heard = Date.now()
    const arrived = heard - began
    writing = writing
      .then(async () => {
        if (writeFailed) return
        const bytes = await data.arrayBuffer()
        await appendPart(keeper, visit, segment, seq, bytes)
        seq++
        progress.saved = true
        savedClock = arrived
        // Show the first recoverable point early, then check at intervals.
        // Stopping runs its own final check.
        if (seq === 2 && progress.state === 'recording') {
          clearTimeout(checkTimer)
          schedule(0)
        }
      })
      .catch(() => {
        // Everything committed before this part stays as it was.
        writeFailed = true
        void stop('storage')
      })
  }
  device.onerror = () => void stop('microphone')
  device.onstop = () => void stop('microphone')
  track.onended = () => void stop('microphone')
  // A call can mute the microphone while the recorder keeps writing silence.
  const muted = () => {
    clearTimeout(muteTimer)
    mutedAt ||= Date.now()
    muteTimer = window.setTimeout(() => {
      if (track.muted) void stop('microphone')
    }, mutedMs)
  }
  track.onmute = muted
  track.onunmute = () => {
    clearTimeout(muteTimer)
    if (!mutedAt) return
    const quiet = Date.now() - mutedAt
    mutedAt = 0
    quietMs += quiet
    progress.missingMs = worthReporting(progress.missingMs + quiet)
    // Save it now. A killed page cannot work this out from the audio.
    void update({ missingMs: progress.missingMs }).catch(() => {})
  }

  let lastTick = Date.now()
  const ticker = window.setInterval(() => {
    const now = Date.now()
    // After the phone suspends the page, give queued parts time to arrive.
    if (now - lastTick > 5000) heard = now
    lastTick = now
    progress.elapsedMs = now - began
    if (progress.elapsedMs >= visitLimitMs) void stop('limit')
    else if (now - heard > silentRecorderMs) void stop('microphone')
    else emit()
  }, 500)

  try {
    device.start(partMs)
  } catch (e) {
    await stop('microphone')
    throw e
  }
  document.addEventListener('visibilitychange', returned)
  void keepAwake()
  if (track.muted) muted()
  emit()
  return { stop, visit }
}
export type VisitSession = Awaited<ReturnType<typeof startVisit>>
