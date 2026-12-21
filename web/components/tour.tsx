'use client'
/* eslint-disable @next/next/no-img-element -- Private previews use the gated media route. */
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react'
import { shownDetail } from '@/lib/shared-facts'
import { type Album } from '@/lib/model'
import { treeURL, type Family, type Tour } from '@/lib/family'
import { together } from '@/lib/timeline'
import { Face, type TourProps } from './tree-reader'
import { preview, Recording, ClipPlayer, TourSignup } from './common'
import { VoicePlayer } from './voices'

export function TourView({
  album,
  index,
  tour,
  setTour,
}: {
  album: Album
  index: Family
  tour: Tour
  setTour: TourProps['setTour']
}) {
  const { stops, at, playing } = tour
  const { key, personId } = stops[at]
  const focus = personId ? index.get(personId) : null
  const chapter = album.chapters.find((c) => c.id === key)
  const story = album.stories.find((s) => s.id === key)
  const photo = album.photos.find(
    (p) => p.id === (story ? story.photo_id : key),
  )
  const clip = album.clips.find((c) => c.id === key)
  const people = photo
    ? together(album, { photo })
    : clip
      ? together(album, { clip })
      : []
  const group = album.chapters.find(
    (c) => c.id === (photo?.chapter_id ?? clip?.chapter_id),
  )
  const media = Boolean(clip || story?.audio_mime)
  const label =
    chapter?.title ??
    (photo ? shownDetail(photo, 'title') : clip?.title) ??
    (story
      ? album.kind === 'family'
        ? 'Voice story'
        : 'Team message'
      : 'Memory unavailable')
  const description = chapter?.summary ?? story?.body ?? photo?.caption ?? ''
  const when = [
    chapter?.period ?? group?.title,
    photo ? shownDetail(photo, 'taken') : clip?.taken,
    photo ? shownDetail(photo, 'place') : clip?.place,
  ]
    .filter(Boolean)
    .join(' · ')
  const [finished, finish] = useState(false)
  const treeChoice = useState(false)
  const [manual, help] = useState(false)
  const container = useRef<HTMLElement>(null)
  const last = at === stops.length - 1
  const family = album.kind === 'family'
  const back =
    tour.back ?? (family && focus ? treeURL(focus.person.id) : '#roles')
  const delay = Math.max(10000, Math.min(90000, description.length * 83))
  useEffect(() => {
    const player =
      container.current?.querySelector<HTMLMediaElement>('audio,video')
    if (!playing) {
      player?.pause()
      return
    }
    let active = true
    const pause = () => {
      if (active && !player?.ended) setTour({ ...tour, playing: false })
    }
    const hidden = () => {
      if (document.hidden) pause()
    }
    const advance = () => {
      if (!active) return
      if (last) {
        setTour({ ...tour, playing: false })
        finish(true)
      } else setTour({ ...tour, at: at + 1 })
    }
    document.addEventListener('visibilitychange', hidden)
    const timeout = media ? undefined : window.setTimeout(advance, delay)
    if (player) {
      player.addEventListener('ended', advance)
      player.addEventListener('pause', pause)
      if (player.ended) player.currentTime = 0
      void player.play().catch(() => {
        if (active) {
          help(true)
          pause()
        }
      })
    }
    return () => {
      active = false
      window.clearTimeout(timeout)
      document.removeEventListener('visibilitychange', hidden)
      player?.removeEventListener('ended', advance)
      player?.removeEventListener('pause', pause)
      player?.pause()
    }
  }, [at, last, playing, media, delay, tour, setTour])
  const move = (to: number, run = false) => {
    finish(false)
    help(false)
    setTour({ ...tour, at: to, playing: run })
  }
  const pause = () => setTour({ ...tour, playing: false })
  return (
    <main className="wrap tour-view">
      <header className="tour-top">
        <a className="text-action" href={back} onClick={pause}>
          <ArrowLeft />
          {focus && family ? 'Explore tree' : 'Browse album'}
        </a>
        <span className="tour-position" aria-live="polite">
          {at + 1} of {stops.length}
        </span>
        <a className="text-action" href={back} onClick={() => setTour(null)}>
          End tour <X />
        </a>
      </header>
      <article
        key={key + at}
        ref={container}
        className={'tour-content' + (photo ? ' illustrated' : '')}
        onPlayCapture={() => {
          if (!playing) move(at, true)
        }}
      >
        {photo && (
          <img
            src={preview(photo)}
            width={photo.width}
            height={photo.height}
            alt={photo.title}
          />
        )}
        <div className="tour-copy">
          {focus && family && (
            <a
              className="text-action"
              href={treeURL(focus.person.id)}
              onClick={pause}
            >
              <Face entry={focus} />
              {focus.person.name}
            </a>
          )}
          {when && <p className="eyebrow">{when}</p>}
          <h1>{label}</h1>
          {clip && <ClipPlayer clip={clip} />}
          {story?.audio_mime &&
            (family ? (
              <VoicePlayer
                album={album}
                story={story}
                treeChoice={treeChoice}
              />
            ) : (
              <Recording id={story.id} narrator={story.narrator} />
            ))}
          {description && <p className="tour-story">{description}</p>}
          {story && !(family && story.audio_mime) && (
            <p className="speaker">{story.narrator}</p>
          )}
          {!!people.length && (
            <div className="tour-people">
              {people.map((p) =>
                family ? (
                  <a
                    className="text-action"
                    href={treeURL(p.id)}
                    key={p.id}
                    onClick={pause}
                  >
                    <Face entry={index.get(p.id)!} />
                    {p.name}
                  </a>
                ) : (
                  <span key={p.id}>{p.name}</span>
                ),
              )}
            </div>
          )}
          {manual && (
            <p role="status">
              Press play on the recording to continue, or choose Next.
            </p>
          )}
        </div>
      </article>
      <div className="tour-remote" role="group" aria-label="Tour controls">
        {finished && <TourSignup newTab />}
        <button className="button" disabled={!at} onClick={() => move(at - 1)}>
          <ChevronLeft />
          Back
        </button>
        <button
          className="button primary"
          onClick={() => move(finished ? 0 : at, !playing)}
        >
          {finished ? (
            <>
              <RotateCcw />
              Replay
            </>
          ) : playing ? (
            <>
              <Pause />
              Pause
            </>
          ) : (
            <>
              <Play />
              Play
            </>
          )}
        </button>
        {last ? (
          <a className="button" href={back} onClick={() => setTour(null)}>
            Done <Check />
          </a>
        ) : (
          <button className="button" onClick={() => move(at + 1)}>
            Next <ChevronRight />
          </button>
        )}
      </div>
    </main>
  )
}
