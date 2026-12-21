'use client'
import { useState } from 'react'
import { History, Undo2 } from 'lucide-react'
import {
  choices,
  earlierValues,
  fieldLimit,
  fieldNames,
  fields,
  yearOptions,
  type Correction,
  type Field,
  type Revision,
} from '@/lib/shared-facts'
import { Alert, Busy, useTask } from './common'

type Apply = (item: Correction) => Promise<void>
const shown = (s: string) => s || 'Unknown'
const action = {
  change: 'changed',
  alternative: 'also remembers',
  merge: 'chose',
  undo: 'restored',
}
function Compare({
  history,
  head,
  save,
}: {
  history: Revision[]
  head: Revision
  save?: Apply
}) {
  const { field, version } = head
  const name = fieldNames[field]
  const accounts = choices(history, field)
  const both = field === 'taken' ? yearOptions(accounts) : null
  const [choice, setChoice] = useState<{ version: number; index: number }>()
  const select = (index: number) => setChoice({ version, index })
  // Keep a typed draft through a refresh, but never reuse a choice by
  // position if someone else has just changed the list.
  const pick =
    choice?.version === version || choice?.index === -1
      ? choice?.index
      : undefined
  const [mine, change] = useState('')
  const { run, busy, error } = useTask()
  const selected =
    pick === -1
      ? mine.trim()
      : pick === -2
        ? both
        : pick !== undefined
          ? accounts[pick]?.value
          : undefined
  return (
    <section
      className="facts-compare"
      aria-label={'Compare ' + name.toLowerCase() + 's'}
    >
      <h3>{name}</h3>
      <p>
        {save
          ? 'Choose what the album should show. All accounts stay in Changes.'
          : 'The family remembers this differently.'}
      </p>
      <div className="facts-options">
        {accounts.map(({ author, value }, i) => (
          <label key={i}>
            {save && (
              <input
                type="radio"
                name={field}
                checked={pick === i}
                onChange={() => select(i)}
              />
            )}
            <span>
              <b>{shown(value)}</b>
              <small>{author}</small>
            </span>
          </label>
        ))}
        {save && both && (
          <label>
            <input
              type="radio"
              name={field}
              checked={pick === -2}
              onChange={() => select(-2)}
            />
            <span>
              <b>{both}</b>
              <small>Keep the date uncertain</small>
            </span>
          </label>
        )}
        {save && (
          <label>
            <input
              type="radio"
              name={field}
              checked={pick === -1}
              onChange={() => select(-1)}
            />
            Write another {name.toLowerCase()}
          </label>
        )}
        {save && pick === -1 && (
          <input
            aria-label={'New ' + name.toLowerCase()}
            value={mine}
            onChange={(e) => change(e.target.value)}
            maxLength={fieldLimit(field)}
            placeholder={field === 'taken' ? 'Around 1985' : name}
          />
        )}
      </div>
      <Alert error={error} />
      {save && (
        <button
          className="button primary"
          type="button"
          disabled={busy || selected == null || (!selected && pick === -1)}
          onClick={() => {
            if (selected != null)
              void run(() =>
                save({ field, base: version, kind: 'merge', value: selected }),
              )
          }}
        >
          {busy && <Busy />}Use this {name.toLowerCase()}
        </button>
      )}
    </section>
  )
}

export function FactHistory({
  history,
  save,
  allowAlternative = true,
  close,
}: {
  history: Revision[]
  save?: Apply
  allowAlternative?: boolean
  close: () => void
}) {
  const [another, open] = useState<Field>()
  const [value, change] = useState('')
  const { run, busy, error, setError } = useTask()
  const latest = (field: Field) => history.find((r) => r.field === field)
  const openQuestions = fields.flatMap((field) => {
    const head = latest(field)
    return head?.kind === 'alternative' ? [head] : []
  })
  const base = another && latest(another)
  return (
    <div className="facts">
      {openQuestions.map((head) => (
        <Compare history={history} head={head} key={head.field} save={save} />
      ))}
      {openQuestions.length > 0 && (
        <button type="button" className="text-action" onClick={close}>
          {save ? 'Leave it open' : 'Back to photo'}
        </button>
      )}
      <h3>
        <History aria-hidden />
        Changes
      </h3>
      {history.length === 0 && <p>Nobody has changed these details yet.</p>}
      <Alert error={error} />
      <ol>
        {history.map((r) => {
          const field = r.field
          const label = fieldNames[field].toLowerCase()
          const active = latest(field) === r && r.kind !== 'alternative'
          const earlier =
            active && save && allowAlternative ? earlierValues(history, r) : []
          return (
            <li key={field + r.version}>
              <p>
                <b>{r.author}</b> {action[r.kind]}{' '}
                {r.kind === 'alternative' ? 'a different ' : 'the '}
                {label}
              </p>
              <div className="facts-diff">
                {r.kind !== 'alternative' && (
                  <>
                    <span>{shown(r.before)}</span> →{' '}
                  </>
                )}
                <strong>{shown(r.value)}</strong>
              </div>
              <time dateTime={r.created_at}>
                {new Date(r.created_at).toLocaleString('en', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </time>
              {save && active && (
                <div className="facts-actions">
                  {r.before !== r.value && (
                    <button
                      className="text-action"
                      disabled={busy}
                      type="button"
                      onClick={() =>
                        void run(() =>
                          save({
                            field,
                            base: r.version,
                            kind: 'undo',
                            value: r.before,
                          }),
                        )
                      }
                    >
                      <Undo2 size={15} aria-hidden />
                      Undo {label}
                    </button>
                  )}
                  {allowAlternative && (
                    <button
                      className="text-action"
                      type="button"
                      onClick={() => {
                        open(field)
                        change('')
                        setError('')
                      }}
                    >
                      I remember it differently
                    </button>
                  )}
                </div>
              )}
              {save && earlier.length > 0 && (
                <details className="facts-earlier">
                  <summary>Earlier {label}s</summary>
                  {earlier.map((value) => (
                    <button
                      key={value}
                      className="text-action"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run(() =>
                          save({
                            field,
                            base: r.version,
                            kind: 'change',
                            value,
                          }),
                        )
                      }
                    >
                      Use “{shown(value)}”
                    </button>
                  ))}
                </details>
              )}
              {save && base === r && active && (
                <form
                  className="stack"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void run(async () => {
                      await save({
                        field,
                        base: r.version,
                        kind: 'alternative',
                        value: value.trim(),
                      })
                      open(undefined)
                    })
                  }}
                >
                  <label>
                    Your {label}
                    <input
                      value={value}
                      maxLength={fieldLimit(field)}
                      onChange={(e) => change(e.target.value)}
                    />
                  </label>
                  <button
                    className="button"
                    disabled={!value.trim() || value.trim() === r.value || busy}
                  >
                    Keep both accounts
                  </button>
                </form>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
