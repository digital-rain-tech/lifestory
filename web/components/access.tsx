'use client'
import { useState } from 'react'
import { ArrowRight, Check, Copy, PenLine, Plus, UserPlus } from 'lucide-react'
import {
  editor,
  memberRoles,
  roleInfo,
  type Chapter,
  type MemberRole,
  type Member,
} from '@/lib/model'
import {
  Alert,
  Busy,
  formatDate,
  useTask,
  LocalLinkNote,
  useLocalLinks,
} from './common'
import type { Props } from './forms'

const field = (data: FormData, name: string) =>
  String(data.get(name) || '').trim()
export function AlbumForm({
  album,
  show,
  create,
  save,
  notify,
}: Props & { create: boolean }) {
  const { busy, run, error } = useTask()
  const [kind, choose] = useState(create ? 'workplace' : album.kind)
  const work = kind === 'workplace'
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        const fields = {
          title: field(f, 'title'),
          dedication: field(f, 'dedication'),
        }
        void run(async () => {
          if (create) {
            const { id } = await save({
              type: 'newAlbum',
              kind: work ? 'workplace' : 'family',
              ...fields,
            })
            // A fresh document drops all in-memory people, photos and drafts from the previous album.
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            window.location.assign('/album?space=' + id)
          } else {
            await save({ type: 'describe', ...fields })
            show(null)
            notify('Album updated')
          }
        })
      }}
    >
      {create && (
        <>
          <label>
            Album type
            <select
              value={kind}
              onChange={(e) =>
                choose(e.target.value === 'family' ? 'family' : 'workplace')
              }
            >
              <option value="workplace">Workplace farewell</option>
              <option value="family">Family album</option>
            </select>
          </label>
          <p>
            {work
              ? 'Group photos, voice notes and videos by the roles you worked in together.'
              : 'Build a family tree around people and the memories they share.'}{' '}
            This album starts empty. Nobody else has access until you invite
            them.
          </p>
        </>
      )}
      <label>
        Album name
        <input
          name="title"
          required
          maxLength={100}
          defaultValue={create ? '' : album.title}
          placeholder={work ? 'Thank you, Sam' : 'Our family'}
        />
      </label>
      <label>
        Opening message
        <textarea
          name="dedication"
          rows={4}
          maxLength={600}
          defaultValue={create ? '' : album.dedication}
          placeholder={
            work
              ? 'What will you remember about working together?'
              : 'A note for everyone in this album'
          }
        />
      </label>
      <Alert error={error} />
      <button className="button primary" disabled={busy}>
        {busy ? <Busy /> : <Check />}
        {create ? 'Create album' : 'Save album'}
      </button>
    </form>
  )
}
export function ChapterForm({
  chapter,
  show,
  save,
  notify,
}: Props & { chapter?: Chapter }) {
  const { busy, run, error } = useTask()
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        void run(async () => {
          const { id } = await save({
            type: 'chapter',
            chapter: chapter?.id ?? null,
            title: field(f, 'title'),
            period: field(f, 'period'),
            summary: field(f, 'summary'),
          })
          show(null)
          location.hash = 'roles/' + id
          notify(chapter ? 'Role updated' : 'Role added')
        })
      }}
    >
      {!chapter && (
        <p className="hint">
          Group memories by team, project or time you worked together. You can
          add photos to this role later.
        </p>
      )}
      <label>
        Role or team
        <input
          name="title"
          required
          maxLength={120}
          defaultValue={chapter?.title}
          placeholder="Our first project together"
        />
      </label>
      <label>
        Years together
        <input
          name="period"
          maxLength={64}
          defaultValue={chapter?.period}
          placeholder="2014–2017"
        />
      </label>
      <label>
        What do you remember?
        <textarea
          name="summary"
          maxLength={2000}
          rows={5}
          defaultValue={chapter?.summary}
          placeholder="I still remember my first day…"
        />
      </label>
      <Alert error={error} />
      <button className="button primary" disabled={busy}>
        {busy ? <Busy /> : <Check />}Save role
      </button>
    </form>
  )
}
export function PersonForm({ show, save, notify }: Props) {
  const { busy, run, error } = useTask()
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const name = field(new FormData(e.currentTarget), 'name')
        void run(async () => {
          const { id } = await save({ type: 'person', name })
          show(null)
          location.hash = 'person/' + id
          notify('Person added')
        })
      }}
    >
      <label>
        Name
        <input name="name" required maxLength={100} />
      </label>
      <p>
        Add a name for tagging photos and recordings. This does not invite
        anyone.
      </p>
      <Alert error={error} />
      <button className="button primary" disabled={busy}>
        {busy ? <Busy /> : <Check />}Save person
      </button>
    </form>
  )
}
export function MemberForm({ album, show, save }: Props) {
  const local = useLocalLinks()
  const { busy, error, run, setError } = useTask()
  const workplace = album.kind === 'workplace'
  const [level, change] = useState<MemberRole>('contributor')
  const [link, set] = useState('')
  const [copied, mark] = useState(false)
  const [label, who] = useState('')
  return link ? (
    <div className="stack">
      <p>
        {local ? 'Local test for' : 'Share this link privately with'}{' '}
        <strong>{label}</strong> for <strong>{album.title}</strong>. The first
        person to accept can join as {level === 'organizer' ? 'an' : 'a'}{' '}
        {level}.
      </p>
      <label>
        Private invitation
        <input readOnly value={link} onFocus={(e) => e.target.select()} />
      </label>
      <LocalLinkNote />
      <small>
        {local
          ? 'Test in a private window on this computer.'
          : 'Copy the whole invitation into a private message.'}{' '}
        Keep everything after the #. It works once within seven days. No email
        was sent.
      </small>
      <button
        className="button primary"
        onClick={() =>
          void run(async () => {
            try {
              await navigator.clipboard.writeText(link)
              mark(true)
            } catch {
              throw new Error('Select the invitation above and copy it.')
            }
          })
        }
      >
        {copied ? <Check /> : <Copy />}
        {copied ? 'Copied' : local ? 'Copy test invitation' : 'Copy invitation'}
      </button>
      <Alert error={error} />
      {workplace && (
        <button
          className="button"
          disabled={busy}
          onClick={() => {
            set('')
            mark(false)
            who('')
            change('contributor')
            setError('')
          }}
        >
          <UserPlus />
          Invite another
        </button>
      )}
      <button className="button" onClick={() => show({ type: 'settings' })}>
        Done
      </button>
    </div>
  ) : (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        void run(async () => {
          const { token } = await save({
            type: 'invite',
            authority: level,
            label,
          })
          if (!token) throw new Error('Could not create the invitation.')
          set(location.origin + '/join#' + token)
        })
      }}
    >
      <LocalLinkNote />
      <p>
        Only <strong>{album.title}</strong> will be shared. Anyone you invite
        can see all its memories, including future additions.
      </p>
      <label>
        Who is this for?
        <input
          required
          value={label}
          onChange={(e) => who(e.target.value)}
          maxLength={100}
          placeholder="Their display name"
        />
      </label>
      <fieldset className="levels">
        <legend>Album access</legend>
        {memberRoles
          .filter(
            (r) => r !== 'organizer' || album.access.authority === 'owner',
          )
          .map((role) => (
            <label key={role}>
              <input
                type="radio"
                name="level"
                value={role}
                checked={level === role}
                onChange={() => change(role)}
              />
              <span>
                <strong>{role[0].toUpperCase() + role.slice(1)}</strong>
                <small>{roleInfo(album.kind, role)}</small>
              </span>
            </label>
          ))}
      </fieldset>
      <small>
        {workplace
          ? 'Create a separate link for each person. Choose Viewer when you’re ready to give the farewell.'
          : 'For one photo only, use the question link on that photo.'}
      </small>
      <Alert error={error} />
      <button className="button primary" disabled={busy}>
        {busy ? <Busy /> : <UserPlus />}Create invitation
      </button>
    </form>
  )
}
export function AlbumAccess({ album, save, show, notify }: Props) {
  const { busy, run, error } = useTask()
  const [confirm, ask] = useState<Member | null>(null)
  const owner = album.access.authority === 'owner'
  return (
    <>
      <p>
        {owner
          ? 'You own this album.'
          : album.access.label + ' · ' + album.access.authority}
      </p>
      {owner && (
        <div className="album-list">
          {album.spaces.map((s) => (
            <a
              href={'/album?space=' + s.id}
              key={s.id}
              aria-current={s.id === album.id ? 'page' : undefined}
            >
              <span>
                {s.title}
                <small>
                  {s.kind === 'family' ? 'Family' : 'Workplace farewell'}
                </small>
              </span>
              {s.id === album.id ? <Check /> : <ArrowRight />}
            </a>
          ))}
          <button
            className="text-action"
            onClick={() => show({ type: 'newAlbum' })}
          >
            <Plus />
            New album
          </button>
        </div>
      )}
      {editor(album.access.authority) && (
        <>
          <button
            className="text-action"
            onClick={() => show({ type: 'describe' })}
          >
            <PenLine />
            Edit album name and message
          </button>
          <h3>Album access</h3>
          {!album.members.length && (
            <p>
              So far, only you can see this album.
              {album.kind === 'family' &&
                ' A question link shares one photo for one reply.'}
            </p>
          )}
          <button
            className="button primary"
            onClick={() => show({ type: 'invite' })}
          >
            <UserPlus />
            Invite someone
          </button>
          {album.members.map((m) => (
            <div className="member-row" key={m.id}>
              <div>
                <strong>{m.label}</strong> · {m.authority}
                <small>
                  {m.joined_at
                    ? 'Joined ' + formatDate(m.joined_at)
                    : m.expires_at
                      ? 'Link valid until ' + formatDate(m.expires_at)
                      : 'Pending'}
                </small>
              </div>
              {(owner || m.authority !== 'organizer') && (
                <button className="text-action" onClick={() => ask(m)}>
                  {m.joined_at ? 'Remove access' : 'Cancel link'}
                </button>
              )}
              {confirm?.id === m.id && (
                <section>
                  <p>
                    {m.joined_at
                      ? 'Remove ' +
                        m.label +
                        ' from all devices? Their contributions will stay in the album. Files already open can remain visible.'
                      : 'Cancel the invitation for ' + m.label + '?'}
                  </p>
                  <button className="button" onClick={() => ask(null)}>
                    Keep
                  </button>{' '}
                  <button
                    className="button red"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await save({ type: 'revoke', member: m.id })
                        ask(null)
                        notify(
                          m.joined_at ? 'Access removed' : 'Link cancelled',
                        )
                      })
                    }
                  >
                    Confirm removal
                  </button>
                </section>
              )}
            </div>
          ))}
          <Alert error={error} />
        </>
      )}
      <small>
        {owner ? (
          <>
            To sign in again as the owner, run <code>node manage.mjs code</code>{' '}
            in the LifeStory folder on the server. Your new code lasts five
            minutes.
          </>
        ) : (
          'Keep the private sign-in code you received when you joined. If you lose it, ask for a new invitation.'
        )}
      </small>
    </>
  )
}
