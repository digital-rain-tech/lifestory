'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Mic, Paperclip, Square, Trash2, Check, PenLine } from 'lucide-react'
import { PassagePicker } from './passage-picker'
import { gap, VisitRecorder } from './visit-recorder'
import { storeReady, type Keeper } from '@/lib/visit-drafts'
import { recordingType } from '@/lib/visit-recorder'
import { audioLimit, type Story } from '@/lib/model'
import type { Answer } from '@/lib/actions'
import { Alert, Busy, Recording, useTask } from './common'

type Mode = 'voice' | 'write'
type Recorder = { device: MediaRecorder; stream: MediaStream; timer: number }
const stopTracks = (s?: MediaStream) => s?.getTracks().forEach((t) => t.stop())
const time = (n: number) =>
  Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')

function Clip({ file, remove }: { file: File; remove: () => void }) {
  const ref = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(file)
    ref.current!.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return (
    <div className="clip">
      <audio
        controls
        ref={ref}
        preload="metadata"
        aria-label="Play your recording"
      />
      <button
        type="button"
        className="icon"
        aria-label="Remove recording"
        onClick={remove}
      >
        <Trash2 />
      </button>
    </div>
  )
}

export default function StoryForm({
  mode: initial = 'write',
  children,
  onSave,
  editing,
  guest = false,
  voiceOnly = false,
  afterName,
  submit = 'Save story',
  visit,
}: {
  // Keep recordings on this device so an interrupted visit can be recovered.
  visit?: { keeper: Keeper; onLive: (live: boolean) => void }
  submit?: string
  mode?: Mode
  children?: ReactNode
  onSave: (values: Answer, file: File | null) => Promise<void>
  editing?: Story
  guest?: boolean
  voiceOnly?: boolean
  afterName?: ReactNode
}) {
  const [mode, setMode] = useState(initial)
  const [file, setFile] = useState<File | null>(null)
  const [source, setSource] = useState<File | null>(null)
  const [missing, setMissing] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const [state, setState] = useState<
    'idle' | 'asking' | 'recording' | 'stopping'
  >('idle')
  const live = useRef<Recorder | null>(null)
  const active = useRef(true)
  const { busy, error, run, setError } = useTask()
  const [recovery, setRecovery] = useState<'checking' | 'ready' | 'none'>(
    visit ? 'checking' : 'none',
  )
  const disabled = busy || state !== 'idle'
  // During a visit, ask for names only after there is something to share.
  const capturing = recovery !== 'none' && !source
  const chooser = useRef<HTMLInputElement>(null)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
      if (live.current) {
        const { device, stream, timer } = live.current
        clearInterval(timer)
        device.onstop = null
        if (device.state !== 'inactive') device.stop()
        stopTracks(stream)
        live.current = null
      }
    }
  }, [])
  const visiting = Boolean(visit)
  useEffect(() => {
    if (!visiting) return
    let current = true
    const possible =
      window.isSecureContext && typeof MediaRecorder !== 'undefined'
    void (possible ? storeReady() : Promise.resolve(false)).then((ok) => {
      if (current) setRecovery(ok ? 'ready' : 'none')
    })
    return () => {
      current = false
    }
  }, [visiting])
  function choose(next: File | null) {
    setError('')
    if (next && (!next.size || next.size > audioLimit)) {
      setError('Choose a recording up to 12 MB.')
      return
    }
    setFile(next)
  }
  function stop() {
    const r = live.current
    if (!r || r.device.state === 'inactive') return
    setState('stopping')
    clearInterval(r.timer)
    r.device.stop()
    stopTracks(r.stream)
  }
  async function record() {
    if (disabled) return
    setError('')
    setSeconds(0)
    setState('asking')
    let stream: MediaStream | undefined
    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === 'undefined'
      )
        throw new Error()
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      })
      if (!active.current) {
        stopTracks(stream)
        return
      }
      const preferred = recordingType()
      const device = new MediaRecorder(stream, {
        ...(preferred ? { mimeType: preferred } : {}),
        audioBitsPerSecond: 64000,
      })
      const chunks: Blob[] = []
      let total = 0,
        failed = false
      device.ondataavailable = (e) => {
        if (e.data.size) {
          chunks.push(e.data)
          total += e.data.size
          if (total > audioLimit - 131072) stop()
        }
      }
      device.onerror = () => {
        failed = true
        stop()
        stopTracks(stream)
      }
      device.onstop = () => {
        if (live.current) clearInterval(live.current.timer)
        stopTracks(stream)
        live.current = null
        if (!active.current) return
        setState('idle')
        if (failed || !total) {
          setError(
            'The microphone stopped. Record again or attach an audio file.',
          )
          return
        }
        const mime = (device.mimeType || chunks[0].type).split(';')[0]
        choose(
          new File(
            chunks,
            'story.' + (mime === 'audio/mp4' ? 'm4a' : mime.split('/')[1]),
            { type: mime },
          ),
        )
      }
      device.start(500)
      const start = Date.now()
      const timer = window.setInterval(() => {
        const t = Math.floor((Date.now() - start) / 1000)
        setSeconds(t)
        if (t >= 600) stop()
      }, 250)
      live.current = { device, stream, timer }
      setState('recording')
    } catch {
      stopTracks(stream)
      if (active.current) {
        setState('idle')
        setError(
          'Couldn’t start the microphone. Allow access in your browser or attach a recording. You can also write your story.',
        )
      }
    }
  }

  const attach = (
    <>
      <input
        hidden
        type="file"
        ref={chooser}
        accept="audio/*,.m4a,.webm,.mp3,.ogg,.wav"
        onChange={(e) => {
          const picked = e.target.files?.[0]
          if (voiceOnly && picked?.size) {
            choose(null)
            setSource(picked)
            setMissing(0)
          } else choose(picked ?? null)
          e.target.value = ''
        }}
      />
      <button
        type="button"
        className="text-action"
        disabled={disabled}
        onClick={() => chooser.current?.click()}
      >
        <Paperclip />
        {voiceOnly ? 'Choose a recording' : 'Attach audio instead'}
      </button>
    </>
  )

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (disabled) return
        const data = new FormData(e.currentTarget)
        const body = String(data.get('body') || '').trim()
        const narrator = String(data.get('narrator') || '').trim()
        if (voiceOnly && !file) {
          setError('Record a story or attach an audio file first.')
          return
        }
        if (!body && !file && !editing?.audio_mime) {
          setError('Start a recording or write a memory before saving.')
          return
        }
        if (!narrator) {
          setError(
            voiceOnly
              ? 'Add the name of the person speaking.'
              : 'Add your name so everyone knows who told this story.',
          )
          return
        }
        void run(() => onSave({ narrator, body }, file))
      }}
    >
      {children}
      {!editing && !voiceOnly && (
        <div
          className="switcher"
          role="group"
          aria-label="How to tell the story"
        >
          <button
            type="button"
            disabled={disabled}
            aria-pressed={mode === 'voice'}
            onClick={() => {
              setMode('voice')
              setError('')
            }}
          >
            <Mic />
            Record
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-pressed={mode === 'write'}
            onClick={() => {
              setMode('write')
              setError('')
            }}
          >
            <PenLine />
            Write
          </button>
        </div>
      )}
      {source && missing > 0 && <p role="status">{gap(missing)}</p>}
      {source ? (
        <PassagePicker
          source={source}
          selection={file}
          disabled={busy}
          pick={choose}
          discard={() => {
            choose(null)
            setSource(null)
          }}
        />
      ) : file ? (
        <Clip file={file} remove={() => choose(null)} />
      ) : visit && recovery === 'checking' ? (
        <Busy />
      ) : visit && recovery === 'ready' ? (
        <VisitRecorder
          keeper={visit.keeper}
          onLive={visit.onLive}
          listen={(next, missingMs) => {
            choose(null)
            setSource(next)
            setMissing(missingMs)
          }}
        >
          {attach}
        </VisitRecorder>
      ) : (
        !editing &&
        mode === 'voice' && (
          <div className="record-panel">
            {state === 'recording' ? (
              <>
                <button type="button" className="button red" onClick={stop}>
                  <Square fill="currentColor" />
                  Stop recording
                </button>
                <span className="timer" role="timer">
                  {time(seconds)} / 10:00
                </span>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="button primary"
                  disabled={disabled}
                  onClick={record}
                >
                  {state === 'idle' ? (
                    <>
                      <Mic />
                      Start recording
                    </>
                  ) : (
                    <Busy />
                  )}
                </button>
                <small>
                  Up to 10 minutes. Listen before you save.
                  {visit &&
                    ' This browser can’t recover an interrupted recording. For a longer visit, use your phone’s recorder and choose the file here.'}
                </small>
                {attach}
              </>
            )}
          </div>
        )
      )}
      {editing?.audio_mime && (
        <Recording id={editing.id} narrator={editing.narrator} />
      )}
      {!capturing && (
        <>
          <label>
            {mode === 'voice' || file || editing?.audio_mime
              ? 'Add a note (optional)'
              : 'Your story'}
            <textarea
              name="body"
              maxLength={12000}
              rows={mode === 'voice' ? 2 : 5}
              defaultValue={editing?.body}
              placeholder="I remember…"
              disabled={busy}
            />
          </label>
          <label>
            {voiceOnly ? 'Who is speaking?' : 'Your name'}
            <input
              name="narrator"
              maxLength={100}
              defaultValue={editing?.narrator}
              autoComplete={voiceOnly ? 'off' : 'name'}
              placeholder={
                voiceOnly ? 'A name or nickname' : 'The name people know you by'
              }
              required
              disabled={busy}
            />
          </label>
          {afterName}
        </>
      )}
      <Alert error={error} />
      {!capturing && (
        <button
          className="button primary"
          disabled={disabled || (!!source && !file)}
        >
          {busy ? <Busy /> : <Check />}
          {busy
            ? 'Saving…'
            : guest
              ? 'Send answer'
              : editing
                ? 'Save changes'
                : submit}
        </button>
      )}
    </form>
  )
}
