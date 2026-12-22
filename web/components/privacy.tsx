'use client'
import { type ReactNode } from 'react'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import './privacy.css'

function PrivacyDetail({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <details
      onToggle={({ currentTarget }) => {
        if (currentTarget.open)
          currentTarget.scrollIntoView({ block: 'nearest' })
      }}
    >
      <summary>
        {title}
        <ChevronDown aria-hidden />
      </summary>
      {children}
    </details>
  )
}

// Shown in the home page's Privacy panel (under an h2 dialog title) and on
// /privacy (under the page's h1), so the section heading level varies.
export default function Privacy({
  heading: H = 'h3',
  waitlist = false,
  contact,
}: {
  heading?: 'h2' | 'h3'
  waitlist?: boolean
  contact?: string
}) {
  return (
    <div className="privacy-note">
      <section>
        <H>Who can see my album?</H>
        <p>
          Everyone who joins sees the whole album. Send each invitation
          privately. The first person to accept it within seven days gets
          access. The album has no set end date.
        </p>
      </section>
      <section>
        <H>What happens to my recordings?</H>
        <p>
          We keep voice notes in your album so members can listen. Owners and
          organizers can download the original files. Removing someone’s access
          won’t erase copies they’ve saved.
        </p>
        <p>
          When you use <strong>Record a story</strong> in a family album, the
          full recording is kept in your browser on that device. Only the part
          you choose to share is sent to the album. The rest stays there after
          you sign out, until you delete it or the browser clears it. On a
          shared device, someone with technical skills could copy it.
        </p>
      </section>
      <section>
        <H>Where is my album kept?</H>
        <p>
          The person running this site chooses where files and messages are
          kept. Ask your host about location, backups and retention.
        </p>
      </section>
      <section>
        <H>Do you use AI on my album?</H>
        <p>
          LifeStory does not train AI on your album. You tag faces yourself. If
          you give an AI assistant details to draft a family tree, check what it
          keeps before sharing.
        </p>
      </section>
      <section>
        <H>What if we stop using LifeStory?</H>
        <p>
          The owner or organizer can download the album and open it offline on a
          computer. To close the album and delete its photos, recordings, videos
          and messages, ask the owner to contact the host.
        </p>
      </section>
      <section>
        <H>Can I remove something?</H>
        <p>
          In a workplace farewell, choose <strong>Delete</strong> under your
          photo, message or clip. Organizers can remove any contribution.
          Deleting a photo keeps its replies. To remove a voice note, delete the
          message that contains it.
        </p>
        <p>
          In a family album, tell the person who invited you what you want to
          change or remove.
        </p>
        <p id="owner">
          {contact ? (
            <>
              <strong>Contact the host</strong>
              <br />
              {contact}
            </>
          ) : (
            <>
              <strong>Contact the host</strong> through the person who sent you
              the invitation.
            </>
          )}{' '}
          The host can see the files and database. Ask them about your
          information and any saved copies.
        </p>
        <a className="text-action" href="/about">
          How albums work <ArrowUpRight />
        </a>
      </section>
      <div>
        <PrivacyDetail title="Sharing links">
          <p>
            Anyone with an active question link can see the album’s name, the
            question and one photo. They can also see its title, date and place
            and the name of the tagged person, if you added those details. The
            link shows when it expires and allows one reply.
          </p>
          <p>
            When your host uses private cloud storage, a copied viewing link may
            open a single file for up to one minute.
          </p>
          <p>
            <strong>Share with family</strong> sends a link to the public film.
            You choose who gets it. LifeStory doesn’t ask for their contact
            details.
          </p>
        </PrivacyDetail>
        <PrivacyDetail title={waitlist ? 'Demo and waitlist' : 'Demo access'}>
          <p>
            The film and demo use a fictional family, with illustrations and
            synthetic voices. The demo can’t open private albums.
          </p>
          <p>
            Your host can issue a one-time demo link. A cookie keeps the demo
            open in this browser for seven days or until you choose{' '}
            <strong>End demo</strong>. We briefly keep codes to check links and
            limit repeat requests.
          </p>
          {waitlist && (
            <p>
              Joining this host’s waitlist is optional. Your host can email you
              when an album is available. Use the link in your confirmation
              email to remove your address, or ask your host.
            </p>
          )}
        </PrivacyDetail>
        <PrivacyDetail title="Services we use">
          <p>
            <strong>PostgreSQL</strong> stores messages, captions, who has
            access{waitlist && ' and, separately, waitlist registrations'}.
          </p>
          <p>
            The default installation saves media on the host’s disk. A host can
            choose private <strong>Cloudflare R2</strong> storage instead.
          </p>
          <p>
            A host can enable <strong>Resend</strong> for demo links
            {waitlist && ' and waitlist emails'}. Email is off by default.
          </p>
        </PrivacyDetail>
      </div>
    </div>
  )
}
