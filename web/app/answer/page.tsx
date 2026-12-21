'use client'
/* eslint-disable @next/next/no-img-element -- The guest gets one private metadata-free preview. */
import { useEffect, useState } from 'react'
import { Check, LockKeyhole } from 'lucide-react'
import { type Invitation } from '@/lib/model'
import {
  Logo,
  Busy,
  failure,
  formatDate,
  request,
  send,
} from '@/components/common'
import StoryForm from '@/components/story-form'
type View = Invitation & { image: string }

export default function Answer() {
  const [task, setTask] = useState<View | null>(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    const token = location.hash.slice(1)
    let active = true
    request<View>('/api/answer', {
      headers: { Authorization: 'Bearer ' + token },
    })
      .then((data) => {
        if (active) setTask(data)
      })
      .catch((err) => {
        if (active) setError(failure(err))
      })
    const restart = () => location.reload()
    window.addEventListener('hashchange', restart)
    return () => {
      active = false
      window.removeEventListener('hashchange', restart)
    }
  }, [])
  return (
    <main className="wrap guest-page">
      <div className="row">
        <Logo />
        <span className="fine">
          <LockKeyhole />
          Private question
        </span>
      </div>
      {error || saved || !task ? (
        <div className="empty">
          {saved ? (
            <>
              <Check />
              <h1>Thank you.</h1>
              <p>
                Your answer is saved with the photo. You can close this page.
              </p>
            </>
          ) : error ? (
            <>
              <h2>Couldn’t open the question</h2>
              <p role="alert">{error}</p>
            </>
          ) : (
            <Busy />
          )}
        </div>
      ) : (
        <>
          <p className="question-from">
            A question from <strong>{task.album}</strong>
          </p>
          <article className="spread">
            <div className="left-page">
              <div className="paper-print">
                <div className="tape" />
                <div className="photo-surface">
                  <img alt={task.title} src={task.image} />
                  {task.x !== null && task.y !== null && (
                    <span
                      className="spot"
                      style={{
                        left: task.x * 100 + '%',
                        top: task.y * 100 + '%',
                      }}
                    />
                  )}
                </div>
                <div className="hand">{task.title}</div>
              </div>
              <p className="fine">
                {[task.place, task.taken].filter(Boolean).join(' · ')}
              </p>
            </div>
            <div className="right-page">
              {task.x !== null && (
                <div className="eyebrow">
                  {task.name || 'The person in the circle'}
                </div>
              )}
              <h1>{task.prompt}</h1>
              <p className="quiet">
                Your answer and name will go into the private{' '}
                {task.kind === 'workplace' ? 'farewell' : 'family'} album. You
                don’t need an account. This link works once, until{' '}
                {formatDate(task.expires)}.
              </p>
              <StoryForm
                guest
                onSave={async (values, file) => {
                  const headers = {
                    Authorization: 'Bearer ' + location.hash.slice(1),
                  }
                  await request('/api/answer', {
                    ...send(values, file),
                    headers,
                  })
                  setSaved(true)
                  setTask(null)
                  history.replaceState(null, '', '/answer')
                  window.scrollTo(0, 0)
                }}
              />
            </div>
          </article>
        </>
      )}
    </main>
  )
}
