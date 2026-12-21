'use client'
import { useEffect, useRef, useState } from 'react'
import { LockKeyhole, Scissors } from 'lucide-react'
import { audioLimit } from '@/lib/model'
import { elapsed, passageIssue, timeLabel } from '@/lib/passage'
import { Alert, Busy, useTask } from './common'

// Keep the original out of the form. The only files that can be submitted
// are a separate preview or a short attachment deliberately chosen in full.
export function PassagePicker({
  source,
  selection,
  pick,
  discard,
  disabled = false,
  whole = true,
}: {
  source: File
  selection: File | null
  pick: (file: File | null) => void
  discard?: () => void
  disabled?: boolean
  whole?: boolean
}) {
  const player = useRef<HTMLAudioElement>(null)
  const returning = useRef(false)
  const task = useRef<AbortController | null>(null)
  const [duration, measure] = useState(0)
  const [start, markStart] = useState<string>()
  const [end, markEnd] = useState<string>()
  const [failed, fail] = useState(false)
  const { busy, error, run, setError } = useTask()
  const selected = selection !== null
  const full = selection === source
  const file = selection ?? source
  const from = start === undefined ? 0 : elapsed(start)
  const lastMark = duration >= 30 ? Math.floor(duration) : duration
  const to = end === undefined ? lastMark : elapsed(end)
  const shorter = from > 0 || (end !== undefined && to < duration - 0.0005)
  const problem = passageIssue(from, to, duration)
  const locked = busy || disabled
  useEffect(() => {
    const el = player.current!
    const url = URL.createObjectURL(file)
    el.src = url
    return () => {
      el.pause()
      URL.revokeObjectURL(url)
    }
  }, [file])
  useEffect(() => () => task.current?.abort(), [])
  function cancel() {
    task.current?.abort()
    discard?.()
  }
  function select(file: File | null) {
    player.current?.pause()
    setError('')
    fail(false)
    returning.current = !file
    pick(file)
  }
  function mark(set: (s: string) => void) {
    const el = player.current!
    el.pause()
    set(timeLabel(el.currentTime))
    setError('')
  }
  function build() {
    if (locked || problem || !shorter) return
    player.current?.pause()
    const controller = new AbortController()
    task.current = controller
    void run(async () => {
      const { makeExcerpt } = await import('@/lib/make-excerpt')
      if (controller.signal.aborted) return
      const clip = await makeExcerpt(source, from, to, controller.signal)
      if (!controller.signal.aborted) select(clip)
    })
  }
  const handle = (isStart: boolean) => {
    const stamp = isStart ? from : to
    const current = Number.isFinite(stamp)
      ? Math.min(duration, Math.max(0, stamp))
      : isStart
        ? 0
        : duration
    return (
      <input
        type="range"
        aria-label={isStart ? 'Trim start' : 'Trim end'}
        aria-valuetext={timeLabel(current)}
        min={0}
        max={duration}
        step={duration >= 30 ? 1 : 0.1}
        value={current}
        disabled={locked}
        onChange={(e) => {
          player.current?.pause()
          const next = e.currentTarget.valueAsNumber
          if (isStart)
            markStart(
              timeLabel(
                Math.max(
                  0,
                  Math.min(Number.isFinite(to) ? to - 0.5 : duration, next),
                ),
              ),
            )
          else
            markEnd(
              timeLabel(
                Math.min(
                  duration,
                  Math.max(Number.isFinite(from) ? from + 0.5 : 0, next),
                ),
              ),
            )
          setError('')
        }}
        onPointerUp={() => {
          if (player.current)
            player.current.currentTime = isStart
              ? current
              : Math.max(0, current - 2)
        }}
      />
    )
  }
  const stamp = (name: string, value: string, write: (s: string) => void) => (
    <div>
      <label>
        {name} time
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          maxLength={13}
          placeholder="0:00"
          value={value}
          disabled={locked}
          onChange={(e) => {
            write(e.target.value)
            setError('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.currentTarget.blur()
            }
          }}
        />
      </label>
      <button
        type="button"
        className="text-action"
        disabled={locked || !duration || failed}
        onClick={() => mark(write)}
      >
        {name} here
      </button>
    </div>
  )
  return (
    <section className="passage" aria-label="Choose what to share">
      <div className="passage-heading">
        {selected ? <Scissors aria-hidden /> : <LockKeyhole aria-hidden />}
        <b>
          {selected
            ? full
              ? 'Whole recording'
              : 'Your clip'
            : 'Full recording'}
        </b>
        {duration > 0 && (
          <span>{timeLabel(selected && !full ? to - from : lastMark)}</span>
        )}
      </div>
      <p>
        {selected
          ? full
            ? 'Everyone in the album will hear this entire recording if you share.'
            : 'Check both ends. Only this preview will be shared.'
          : 'The original stays on your phone.'}
      </p>
      <audio
        ref={player}
        controls
        preload="metadata"
        aria-label={selected ? 'Play your selection' : 'Play private recording'}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget
          if (!selected && Number.isFinite(el.duration)) measure(el.duration)
          if (returning.current && !selected && from > 0 && from < el.duration)
            el.currentTime = from
          returning.current = false
        }}
        onDurationChange={(e) => {
          const t = e.currentTarget.duration
          if (!selected && Number.isFinite(t) && t > 0) measure(t)
        }}
        onError={() => {
          if (selected) pick(null)
          fail(true)
        }}
      />
      <Alert
        error={
          failed
            ? 'This recording won’t play here. Try a separate MP3, WAV or M4A copy.'
            : error
        }
      />
      {selected ? (
        <button
          type="button"
          className="text-action"
          disabled={locked}
          onClick={() => select(null)}
        >
          {full ? 'Choose a shorter part' : 'Change selection'}
        </button>
      ) : (
        !failed && (
          <>
            {whole &&
              duration > 0 &&
              duration <= 600 &&
              source.size <= audioLimit &&
              !start &&
              !end && (
                <button
                  className="button"
                  type="button"
                  disabled={locked}
                  onClick={() => select(source)}
                >
                  Use whole recording
                </button>
              )}
            <p>Drag the handles or type times. Keep the part in blue.</p>
            {duration > 0 && (
              <div className="passage-track">
                <div aria-hidden="true">
                  {Number.isFinite(from) &&
                    Number.isFinite(to) &&
                    to <= duration + 0.0005 &&
                    from < to && (
                      <span
                        style={{
                          left: (100 * from) / duration + '%',
                          right: Math.max(0, 100 * (1 - to / duration)) + '%',
                        }}
                      />
                    )}
                </div>
                {handle(true)}
                {handle(false)}
              </div>
            )}
            <div className="passage-times">
              {stamp('Start', start ?? '0:00', markStart)}
              {stamp(
                'End',
                end ?? (duration ? timeLabel(lastMark) : ''),
                markEnd,
              )}
            </div>
            <p className="passage-help" aria-live="polite">
              {duration && problem
                ? problem
                : 'You can also pause the recording and tap Start here or End here.'}
            </p>
            <button
              className="button primary"
              type="button"
              disabled={locked || !!problem || !shorter}
              onClick={build}
            >
              {busy ? <Busy /> : <Scissors aria-hidden />}
              {busy
                ? 'Making preview…'
                : problem || !shorter
                  ? 'Preview clip'
                  : 'Preview ' + timeLabel(to - from)}
            </button>
            <small className="passage-note">
              Leave a pause at each end. For compressed audio the first and last
              0.1 seconds are muted.
            </small>
          </>
        )
      )}
      {discard && (
        <button
          className="text-action"
          type="button"
          disabled={disabled}
          onClick={cancel}
        >
          Choose another recording
        </button>
      )}
    </section>
  )
}
