'use client'

import Link from 'next/link'
import { useState, useEffect } from 'react'
import { Alert, Busy, useTask, request } from '@/components/common'
import styles from './access.module.css'

function post<T>(body: unknown, path = '/api/demo-access') {
  return request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export default function AccessForm({
  ready,
  waitlist,
}: {
  ready: boolean
  waitlist: boolean
}) {
  const [mode, setMode] = useState<'start' | 'request' | 'sent' | 'open'>(
    'start',
  )
  const [optIn, setOptIn] = useState<'none' | 'sent' | 'failed'>('none')
  const { error, setError, run, busy } = useTask()
  useEffect(() => {
    function readLink() {
      const link = location.hash.startsWith('#open/')
      setMode(link ? 'open' : 'request')
      setError('')
    }
    const start = window.setTimeout(readLink, 0)
    window.addEventListener('hashchange', readLink)
    return () => {
      window.clearTimeout(start)
      window.removeEventListener('hashchange', readLink)
    }
  }, [setError])
  function restart() {
    history.replaceState(null, '', location.pathname + location.search)
    setMode('request')
    setError('')
    setOptIn('none')
  }
  if (mode === 'start') return <Busy />
  if (mode === 'sent')
    return (
      <section role="status">
        <h1>Check your inbox</h1>
        <p>
          Open the email titled “Your LifeStory demo link” on the device you
          want to use. The link works once and expires in 15 minutes.
        </p>
        {optIn === 'sent' && (
          <p>
            If you’re new to the waitlist, confirm your spot in the separate
            waitlist email.
          </p>
        )}
        {optIn === 'failed' && (
          <p>
            Your demo link is on its way. We couldn’t send the waitlist email.{' '}
            <Link href="/#join">Try the waitlist again</Link>.
          </p>
        )}
        <button onClick={restart}>Use a different email</button>
      </section>
    )
  if (mode === 'open')
    return (
      <section>
        <h1>Open the full demo?</h1>
        <p>
          You’ll have access on this browser for seven days. On a shared device,
          choose “End demo” when you finish.
        </p>
        <button
          className="button primary"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const token = /^#open\/([\w-]{43})$/.exec(location.hash)?.[1]
              if (!token)
                throw new Error(
                  'This link is incomplete. Request a new one below.',
                )
              const { path } = await post<{ path: string }>({
                action: 'open',
                token,
              })
              history.replaceState(null, '', '/access')
              location.replace(path)
            })
          }
        >
          {busy && <Busy />}Open demo
        </button>
        <Alert error={error} />
        <button onClick={restart} disabled={busy}>
          Request a new link
        </button>
      </section>
    )
  if (!ready)
    return (
      <section>
        <h1>Try the full demo</h1>
        <p>
          Ask your host for a demo link. It opens Ah Ling’s fictional album for
          seven days in this browser.
        </p>
        <p>
          <strong>Running your own copy?</strong> In a second terminal, run{' '}
          <code>node manage.mjs demo</code> in the LifeStory folder. Open the
          link within 15 minutes.
        </p>
        <p>
          Have a sign-in code? <a href="/album">Open your album</a>
        </p>
      </section>
    )
  return (
    <section>
      <h1>Try the full demo</h1>
      <p>
        Take a tour of Ah Ling’s album, then try organising her photos yourself.
        No uploads needed.
      </p>
      <p>
        This fictional family uses illustrations and synthetic voices. In your
        own album, you record your family’s real voices.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const email = data.get('email')
          const website = data.get('website')
          const next = new URLSearchParams(location.search).get('next')
          const destination =
            next === 'keeper' || next === 'faces'
              ? next
              : location.hash.startsWith('#tree/')
                ? 'tree'
                : 'demo'
          void run(async () => {
            await post({ action: 'request', email, website, destination })
            if (waitlist && data.get('launch') === 'yes') {
              try {
                await post({ email, website }, '/api/waitlist')
                setOptIn('sent')
              } catch {
                setOptIn('failed')
              }
            }
            setMode('sent')
          })
        }}
      >
        <label>
          Email address
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            inputMode="email"
            maxLength={254}
            required
            disabled={busy}
          />
        </label>
        <label className={styles.trap} aria-hidden="true">
          Website
          <input name="website" autoComplete="off" tabIndex={-1} />
        </label>
        {waitlist && (
          <label className={styles.check}>
            <input name="launch" type="checkbox" value="yes" disabled={busy} />
            Let me know when this host can set up my album. I’ll confirm in a
            separate email.
          </label>
        )}
        <button className="button primary" type="submit" disabled={busy}>
          {busy && <Busy />}Email me a link
        </button>
        <Alert error={error} />
        <p className={styles.note}>
          The one-time link gives you seven days of access.{' '}
          {waitlist
            ? 'We use your email only for the demo unless you join the waitlist.'
            : 'Your email is only used for this demo link.'}
        </p>
      </form>
    </section>
  )
}
