'use client'
import { useEffect, useState } from 'react'
import { Logo, Busy, Alert, useTask, request } from '@/components/common'
import Link from 'next/link'
import { Check } from 'lucide-react'

export default function Consent({ ready }: { ready: boolean }) {
  const [action, setAction] = useState('')
  const [done, setDone] = useState(false)
  const { error, run, busy } = useTask()
  useEffect(() => {
    const read = () => {
      setAction(
        /^#(confirm|cancel)\/[\w-]{43}$/.test(location.hash)
          ? location.hash.slice(1).split('/')[0]
          : 'invalid',
      )
      setDone(false)
    }
    const start = window.setTimeout(read, 0)
    window.addEventListener('hashchange', read)
    return () => {
      window.clearTimeout(start)
      window.removeEventListener('hashchange', read)
    }
  }, [])
  const cancel = action === 'cancel'
  return (
    <main className="center-page">
      <div className="gate">
        <Logo />
        <div className="bookplate stack">
          {!action ? (
            <Busy />
          ) : done ? (
            <>
              <h1>{cancel ? 'You’re off the list.' : 'You’re on the list.'}</h1>
              <p>
                {cancel
                  ? 'Your address has been removed from the LifeStory waitlist.'
                  : 'Your host can now let you know when an album is available.'}
              </p>
            </>
          ) : !cancel && !ready ? (
            <>
              <h1>This site has no active waitlist</h1>
              <p>
                If you have a link to remove your address, open the whole link
                from your original email. For an album invitation, ask the host.
              </p>
              <a className="button primary" href="/album">
                Sign in to your album
              </a>
            </>
          ) : action === 'invalid' ? (
            <>
              <h1>Confirm or leave the waitlist</h1>
              <p>
                Open the link in your LifeStory email to confirm your spot or
                remove your address. This page only works from that link.
              </p>
              <p>No email yet?</p>
              <div className="signup-next">
                <Link className="button primary" href="/#waitlist">
                  Join the waitlist
                </Link>
                <a className="text-action" href="/demo">
                  Try the demo
                </a>
              </div>
            </>
          ) : (
            <>
              <h1>{cancel ? 'Leave the waitlist?' : 'Confirm your email'}</h1>
              <p>
                {cancel
                  ? 'Remove your address from this host’s waitlist.'
                  : 'Join the waitlist to hear when this host can set up your album.'}
              </p>
              <button
                className="button primary"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const token = location.hash.split('/')[1]
                    await request('/api/waitlist', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ action, token }),
                    })
                    history.replaceState(null, '', '/signup')
                    setDone(true)
                  })
                }
              >
                {busy ? <Busy /> : <Check />}
                {cancel ? 'Remove my address' : 'Confirm my spot'}
              </button>
              <Alert error={error} />
            </>
          )}
          <Link className="text-action" href="/">
            Back to LifeStory
          </Link>
        </div>
      </div>
    </main>
  )
}
