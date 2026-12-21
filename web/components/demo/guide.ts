'use client'
import { useEffect, useRef, useState } from 'react'
import { pages, type Page } from '@/lib/ah-ling'
import { notes } from '@/lib/voice-notes'

// Keep one media element alive for the whole tour so a single gesture starts it
// on a phone. Each chapter is independently seekable, including when paused.
export function useGuide(follow: (page: Page, replace: boolean) => void) {
  const player = useRef<HTMLAudioElement>(null)
  const [playing, play] = useState(false)
  const [mute, silence] = useState(false)
  const [error, fail] = useState(false)
  const [bookmark, mark] = useState<Page>()
  const [time, seek] = useState(0)
  const [finished, finish] = useState(false)
  const playingPage = useRef<Page | undefined>(undefined)
  useEffect(() => {
    const element = player.current!
    function pauseHidden() {
      if (document.hidden) element.pause()
    }
    document.addEventListener('visibilitychange', pauseHidden)
    return () => document.removeEventListener('visibilitychange', pauseHidden)
  }, [])
  function pause() {
    player.current?.pause()
    play(false)
  }
  function start(page: Page, resume = false) {
    const element = player.current!
    if (!resume || playingPage.current !== page || finished) {
      element.currentTime = notes[page.id].at
      seek(notes[page.id].at)
    }
    playingPage.current = page
    mark(page)
    finish(false)
    fail(false)
    follow(page, false)
    void element.play().catch((err: unknown) => {
      if (err instanceof Error && err.name === 'AbortError') return
      fail(true)
      play(false)
    })
  }
  function timeUpdate() {
    const el = player.current!
    const time = el.currentTime
    if (!el.paused) {
      const current = pages.findLast((p) => notes[p.id].at <= time + 0.005)
      if (current && current !== playingPage.current) {
        playingPage.current = current
        mark(current)
        follow(current, true)
      }
    }
    seek(time)
  }
  function end() {
    play(false)
    mark(undefined)
    finish(true)
  }
  return {
    playing,
    mute,
    error,
    bookmark,
    finished,
    start,
    pause,
    time,
    toggleSound: () => silence(!mute),
    audio: {
      ref: player,
      muted: mute,
      onPlay: () => play(true),
      onPause: () => play(false),
      onTimeUpdate: timeUpdate,
      onEnded: end,
    },
  }
}
