'use client'
import { useState, useEffect, useRef } from 'react'
import { ArrowRight, Check, Copy } from 'lucide-react'
import {
  Busy,
  Logo,
  request,
  Alert,
  useTask,
  failure,
  announceSignIn,
} from '@/components/common'
import { roleInfo, type MemberRole, type Space } from '@/lib/model'
import { AboutButton } from '@/components/about'
type Invite = {
  title: string
  kind: Space['kind']
  authority: MemberRole
  label: string
}
const post = (data: object) =>
  request<{ returnCode?: string }>('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
export default function Join() {
  const token = useRef('')
  const [invite, set] = useState<Invite | null>()
  const [code, show] = useState('')
  const [copied, mark] = useState(false)
  const { busy, run, error, setError } = useTask()
  useEffect(() => {
    // Keep an unused invitation intact for copying and refreshing. The
    // fragment never goes in an HTTP URL or into persistent app storage.
    token.current = location.hash.slice(1)
    let current = true
    const reload = () => location.reload()
    window.addEventListener('hashchange', reload)
    const preview = /^[\w-]{43}$/.test(token.current)
      ? request<Invite>('/api/session', {
          headers: { Authorization: 'Bearer ' + token.current },
        })
      : Promise.resolve(null)
    preview
      .then((data) => {
        if (current) set(data)
      })
      .catch((e) => {
        if (current) setError(failure(e))
      })
    return () => {
      current = false
      window.removeEventListener('hashchange', reload)
    }
  }, [setError])
  return (
    <main className="center-page">
      <div className="gate">
        <Logo />
        <div className="bookplate stack">
          {code ? (
            <>
              <h1>Welcome, {invite?.label}.</h1>
              <p>
                Save this private sign-in code now. Use it to open this album
                again on any device. Anyone who has it can sign in as you.
              </p>
              <label>
                My sign-in code
                <input
                  readOnly
                  value={code}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <button
                className="button"
                onClick={() =>
                  void run(async () => {
                    try {
                      await navigator.clipboard.writeText(code)
                      mark(true)
                    } catch {
                      throw new Error('Select and copy the code above.')
                    }
                  })
                }
              >
                {copied ? <Check /> : <Copy />}
                {copied ? 'Copied' : 'Copy sign-in code'}
              </button>
              <a href="/album" className="button primary">
                Open album <ArrowRight />
              </a>
            </>
          ) : invite ? (
            <>
              <span className="eyebrow">
                Private invitation · {invite.authority}
              </span>
              <h1>{invite.title}</h1>
              <p>
                This link is for {invite.label}.{' '}
                {roleInfo(invite.kind, invite.authority)}
              </p>
              <p className="quiet">
                Use the link once. You’ll receive your own code to return.
              </p>
              {error.startsWith('Sign out') ? (
                <button
                  className="button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await post({ signOut: true })
                      announceSignIn(true)
                    })
                  }
                >
                  Sign out of open album
                </button>
              ) : (
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const result = await post({ invite: token.current })
                      announceSignIn()
                      token.current = ''
                      history.replaceState(history.state, '', '/join')
                      show(result.returnCode!)
                    })
                  }
                >
                  {busy ? <Busy /> : 'Accept invitation'}
                </button>
              )}
            </>
          ) : invite === null ? (
            <>
              <h1>Part of this link is missing</h1>
              <p>
                Go back to the original message and copy the whole invitation,
                including the # and everything after it. Paste it into your
                browser’s address bar.
              </p>
              <p>If you’ve already joined, use your saved sign-in code.</p>
            </>
          ) : !error ? (
            <Busy />
          ) : (
            <h1>Invitation unavailable</h1>
          )}
          <Alert error={error} />
          {!code && (
            <a href="/album" className="text-action">
              Already joined? Sign in
            </a>
          )}
        </div>
        {!code && <AboutButton />}
      </div>
    </main>
  )
}
