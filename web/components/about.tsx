'use client'

import { useState, type ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowUpRight, Check, ChevronDown, Copy } from 'lucide-react'
import { editor, type Authority, type Space } from '@/lib/model'
import { Modal, useLocalLinks } from './common'
import styles from './about.module.css'

type Audience = { kind: Space['kind']; role: Authority }

// A member may be looking at an invitation, an album or a particular photo.
// Only the public introduction is ever placed on the clipboard.
function CopyIntroduction() {
  const local = useLocalLinks()
  const publicPage =
    typeof window === 'undefined'
      ? '/about'
      : new URL('/about', window.location.origin).href
  const [state, setState] = useState<'ready' | 'copied' | 'manual'>('ready')
  return (
    <div className={styles.share}>
      <button
        className="text-action"
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(publicPage)
            setState('copied')
          } catch {
            setState('manual')
          }
        }}
      >
        {state === 'copied' ? <Check /> : <Copy />}{' '}
        {local ? 'Copy local link' : 'Copy public link'}
      </button>
      <small role="status">
        {local
          ? state === 'copied'
            ? 'Copied. This link works only on this computer.'
            : 'This link works only on this computer.'
          : state === 'manual'
            ? 'Select and copy this public link.'
            : state === 'copied'
              ? 'Copied. This link only opens the introduction.'
              : 'Share this introduction without giving access to an album.'}
      </small>
      {state === 'manual' && (
        <input
          readOnly
          aria-label="Public LifeStory link"
          value={publicPage}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  )
}

function Here({ kind, role }: Audience) {
  const manager = editor(role)
  if (kind === 'family')
    return (
      <p className={styles.here}>
        <strong>In this family album</strong>
        {manager
          ? 'Open a photo to record a story or ask a relative what they remember.'
          : role === 'contributor'
            ? 'Choose Add a memory under a photo to write a note or record your voice. You can also add a photo of your own.'
            : 'Choose a year or a person to find a memory. Play the tour to hear the stories in order.'}
      </p>
    )
  return (
    <p className={styles.here}>
      <strong>In this farewell</strong>
      {manager ? (
        <>
          Invite colleagues as contributors. When everyone has signed, choose{' '}
          <b>Download album</b> to give your colleague a copy to keep.
        </>
      ) : role === 'contributor' ? (
        <>
          Choose <b>Write a message</b>, or <b>Add a memory</b> under the card
          or a photo. Write a note or record your voice. You don’t need a photo
          of your own.
        </>
      ) : (
        <>
          Choose <b>Play the tour</b> to hear the team’s messages in order, or
          browse the photos at your own pace.
        </>
      )}
    </p>
  )
}

export function Introduction({
  audience,
  inAlbum = false,
  children,
}: {
  audience?: Audience
  inAlbum?: boolean
  children?: ReactNode
}) {
  const link = inAlbum ? { target: '_blank', rel: 'noopener noreferrer' } : {}
  return (
    <div className={styles.intro}>
      <p className={styles.lead}>
        LifeStory is a private album for families and teams. Share a photo, then
        ask the people who were there to write what they remember or record it
        in their own voice.
      </p>
      {audience ? (
        <Here {...audience} />
      ) : (
        <p>
          Ask Mum who’s laughing in an old family photo. Or put together a
          farewell for a colleague and ask the team, “What did they teach you
          that you still do?”
        </p>
      )}
      <a className={styles.example} href="/preview/blue.html" {...link}>
        <Image
          src="/ah-ling/shop.webp"
          unoptimized
          width={1232}
          height={928}
          alt=""
        />
        <span>
          <strong>
            Hear Ah Ling’s voice notes <ArrowUpRight />
          </strong>
          <small>
            Meet a fictional family in 15 illustrated Cantonese voice notes with
            English and Chinese text.
          </small>
        </span>
      </a>
      <section className={styles.faq} aria-label="Frequently asked questions">
        <details>
          <summary>
            Who can see the album?
            <ChevronDown />
          </summary>
          <p>
            Everyone invited to join can see the whole album. A one-photo
            question lets a guest see that picture and reply once. Owners and
            organizers can download originals, so only add things you’re
            comfortable sharing.
          </p>
        </details>
        <details>
          <summary>
            Can I keep a copy?
            <ChevronDown />
          </summary>
          <p>
            The owner or organizer can download the whole album as a ZIP.
            Extract it on a computer and open <b>index.html</b> to see the
            photos, read messages and play recordings offline. It uses an{' '}
            <a
              href="https://github.com/digital-rain-tech/lifestory-album"
              {...link}
            >
              open format
            </a>
            , so the copy still works if LifeStory is gone.
          </p>
        </details>
        <details>
          <summary>
            How do I come back on another device?
            <ChevronDown />
          </summary>
          <p>
            Accept your invitation once and save the sign-in code that starts
            with <b>LS-</b>. On your other device,{' '}
            <a href="/album" {...link}>
              sign in to your album
            </a>{' '}
            with that code. If you lose it, ask the person who invited you for a
            new invitation.
          </p>
        </details>
        <details>
          <summary>
            Can I start my own album?
            <ChevronDown />
          </summary>
          <p>
            Ask the person running this site to start an album for you, or run
            LifeStory on your own computer. You can try a sample album first.
          </p>
          <div className={styles.actions}>
            <a href="/demo" {...link}>
              Try the demo
            </a>
            <Link href="/#join" prefetch={false} {...link}>
              Start your own album
            </Link>
          </div>
        </details>
        {children}
      </section>
      <CopyIntroduction />
    </div>
  )
}

export function AboutButton({
  audience,
  compact,
}: {
  audience?: Audience
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className={[
          'text-action',
          styles.trigger,
          compact ? styles.compact : '',
        ].join(' ')}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label="About LifeStory"
      >
        <span>
          About<span className={styles.product}> LifeStory</span>
        </span>
      </button>
      {open && (
        <Modal close={() => setOpen(false)} title="What is LifeStory?">
          <Introduction audience={audience} inAlbum />
        </Modal>
      )}
    </>
  )
}
