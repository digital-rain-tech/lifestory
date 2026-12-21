'use client'
import Image from 'next/image'
import { useState } from 'react'
import {
  ArrowRight,
  LockKeyhole,
  RotateCw,
  Share,
  Play,
  MailCheck,
} from 'lucide-react'
import { shareStory, storyUrl } from '@/public/preview/share.js'
import {
  Logo,
  Alert,
  Busy,
  Modal,
  useTask,
  request,
  useLocalLinks,
} from './common'
import Privacy from './privacy'

function Waitlist() {
  const { busy, error, run } = useTask()
  const [sent, setSent] = useState(false)
  if (sent)
    return (
      <div className="received" role="status">
        <MailCheck />
        <div>
          <h2>Check your inbox</h2>
          <p>
            Use the link in the email to confirm your spot. Already confirmed?
            You’re on the list.
          </p>
          <button className="text-action" onClick={() => setSent(false)}>
            Use a different email
          </button>
        </div>
      </div>
    )
  return (
    <form
      id="join"
      className="signup"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        void run(async () => {
          await request('/api/waitlist', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: data.get('email'),
              website: data.get('website'),
            }),
          })
          setSent(true)
        })
      }}
    >
      <div className="subscribe">
        <input
          type="email"
          required
          name="email"
          aria-label="Your email address"
          placeholder="Your email address"
          autoComplete="email"
          inputMode="email"
          maxLength={254}
          disabled={busy}
        />
        <label className="trap" aria-hidden="true">
          Website
          <input type="text" name="website" autoComplete="off" tabIndex={-1} />
        </label>
        <button type="submit" disabled={busy} className="button primary">
          {busy ? (
            <>
              <Busy />
              Joining…
            </>
          ) : (
            <>
              Join the waitlist <ArrowRight />
            </>
          )}
        </button>
      </div>
      <Alert error={error} />
      <p className="fine">
        Your host will email you to confirm, then let you know when an album is
        available. The confirmation email has a link to remove your address at
        any time.
      </p>
    </form>
  )
}
function Sample({ play }: { play: () => void }) {
  const [turned, flip] = useState(false)
  return (
    <figure className="demo">
      <p className="sample-credit">
        Ah Ling’s family is fictional. This example uses illustrations and
        synthetic voices.
      </p>
      <button
        className={'turn' + (turned ? ' turned' : '')}
        type="button"
        onClick={() => (turned ? flip(false) : play())}
        aria-label={
          turned
            ? 'Turn back to the photo'
            : 'Play Seven Minutes Fast, 42 second film'
        }
      >
        <span className="demo-front" aria-hidden={turned}>
          <Image
            src="/ah-ling/shop.webp"
            width={1232}
            height={928}
            alt="Ah Ling in red, laughing with her father in his Hong Kong watch shop. A fictional scene."
            preload
            unoptimized
          />
          <span className="splash-play">
            <span>
              <Play fill="currentColor" />
            </span>
            Watch the film <small>0:42</small>
          </span>
        </span>
        <span className="demo-back" aria-hidden={!turned}>
          <span className="eyebrow">Ah Ling’s voice note</span>
          <span className="question-sample">
            Why was the clock seven minutes fast?
          </span>
          <span className="answer-sample">
            Dad closed at eight. If he went by the shop clock, we had time for
            two songs before the news.
          </span>
          <span className="sign">Ah Ling</span>
          <span className="turn-icon">
            <RotateCw />
          </span>
        </span>
      </button>
      <figcaption>
        <span>Ah Ling and her dad · Hong Kong, 1984</span>
        <button
          type="button"
          onClick={() => flip(!turned)}
          className="flip-hint"
        >
          {turned ? 'Back to the photo' : 'Read Ah Ling’s answer'}{' '}
          <RotateCw aria-hidden />
        </button>
      </figcaption>
      <a className="listen-family" href="/preview/blue.html">
        Hear Ah Ling’s voice notes <ArrowRight />
      </a>
      <p className="fiction-note">
        15 Cantonese voice notes with English and Chinese text.
      </p>
    </figure>
  )
}
function ShareWithFamily({ quiet = false }: { quiet?: boolean }) {
  const local = useLocalLinks()
  const [result, setResult] = useState('')
  const url = storyUrl() + '#film'
  return (
    <div className="family-share">
      <button
        className={quiet ? 'button' : 'button primary'}
        type="button"
        onClick={async () => {
          setResult(await shareStory(url, 'Could we do this for our family?'))
        }}
      >
        <Share aria-hidden />
        {local ? 'Copy local link' : 'Share with family'}
      </button>
      {local && <small>This link works only on this computer.</small>}
      <span role="status">
        {result === 'copied' &&
          (local ? 'Link copied.' : 'Link copied. Paste it into a message.')}
        {result === 'manual' && (
          <label>
            {local ? 'Copy this local link' : 'Copy this public link'}
            <input
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
            />
          </label>
        )}
      </span>
    </div>
  )
}

function AlbumDemo({ ready }: { ready: boolean }) {
  return (
    <div className="album-demo">
      <h2>See how an album works</h2>
      <p>
        {ready
          ? 'Tour Ah Ling’s sample album, then try organizing her photos yourself.'
          : 'Use a demo link to explore Ah Ling’s sample album. You can listen to her voice notes right away.'}
      </p>
      <a className="text-action" href="/demo">
        Try the demo <ArrowRight />
      </a>
    </div>
  )
}

export default function Teaser({
  ready,
  waitlist,
  contact,
}: {
  ready: boolean
  waitlist: boolean
  contact?: string
}) {
  const local = useLocalLinks()
  const [panel, show] = useState<'privacy' | 'film' | null>(null)
  return (
    <div className="splash" id="film">
      <header className="splash-head" id="story">
        <a href="#story" className="splash-home">
          <Logo />
        </a>
        <div>
          <a className="home-only" href="/demo">
            Try the demo
          </a>
          <a className="film-only" href="/about">
            About
          </a>
          <a href="/album" aria-label="Sign in">
            <LockKeyhole />
            <span>Sign in</span>
          </a>
        </div>
      </header>
      <main>
        <div className="splash-main">
          <article className="pitch">
            <h1 className="home-only">What were you two laughing about?</h1>
            <p className="album-purpose home-only">
              LifeStory is a private photo album for your family, or a farewell
              for a colleague. Ask someone who was there, and keep their answer
              in their own voice beside the photo.
            </p>
            <div className="hero-actions home-only">
              <a
                className="button primary"
                href={waitlist ? '/demo' : '/album'}
              >
                {waitlist ? 'Try the demo' : 'Open your album'} <ArrowRight />
              </a>
              <a
                className="text-action"
                href={waitlist ? '#waitlist' : '/preview/blue.html'}
              >
                {waitlist ? 'Join the waitlist' : 'Hear the sample story'}
              </a>
            </div>
            <p className="beta-note home-only">
              {waitlist
                ? 'We’ll email you a link to the sample album. You don’t need to upload anything.'
                : 'Open your invitation link to join. Use your sign-in code to come back.'}
            </p>
            <h1 className="film-only">Could we do this for our family?</h1>
            <p className="album-purpose film-only">
              <strong>Ask Mum about an old photo.</strong> Save her original
              voice recording with it in your private LifeStory album.
            </p>
            <div className="film-only">
              <AlbumDemo ready={ready} />
            </div>
          </article>
          <Sample play={() => show('film')} />
        </div>
        <section className="trust home-only" aria-label="Privacy">
          <h2>Private by default</h2>
          <ul>
            <li>
              Only album members can see the whole album. You can share one
              photo with a guest to ask a question.
            </li>
            <li>
              We don’t use your photos, recordings or messages to train AI.
            </li>
            <li>
              The owner can download the whole album to keep. For help removing
              something, <a href="/privacy#owner">contact the host</a>.
            </li>
          </ul>
          <a className="text-action" href="/privacy">
            Read the privacy notice <ArrowRight />
          </a>
        </section>
        <section className="family-invitation home-only">
          <div>
            <h2>Could we do this for our family?</h2>
            <p>
              {local
                ? 'Watch the 42-second film together here. To send a link to another device, follow “Optional network setup” in the README.'
                : 'Send a link to the 42-second film to the person who keeps your family photos.'}
            </p>
          </div>
          <ShareWithFamily quiet />
        </section>
        <section className="launch-invitation">
          <div className="home-only">
            <AlbumDemo ready={ready} />
            <div className="album-demo farewell-note">
              <h2>Saying goodbye to a colleague?</h2>
              <p>
                Collect the team’s photos, messages and voice notes in one
                private farewell album.
              </p>
              <a className="text-action" href="/about">
                See how a farewell works <ArrowRight />
              </a>
            </div>
          </div>
          <div className="film-only">
            <h2>Have a photo in mind?</h2>
            <p>
              {local
                ? 'Watch the film together on this computer.'
                : 'Send the film to the person you’d like to ask about it.'}
            </p>
            <ShareWithFamily />
          </div>
          <div id={waitlist ? 'waitlist' : 'setup'}>
            {waitlist ? (
              <>
                <h2>Hear when you can start your own album</h2>
                <p>
                  Signing up is optional. You can watch the film without
                  joining.
                </p>
                <Waitlist />
              </>
            ) : (
              <>
                <h2 id="join">Want to make your own album?</h2>
                <p>
                  Ask your host for an invitation or run LifeStory on your
                  computer. Setup instructions are in the download.
                </p>
                <a
                  className="text-action"
                  download
                  href="/lifestory-source.zip"
                >
                  Download LifeStory <ArrowRight />
                </a>
              </>
            )}
          </div>
        </section>
      </main>
      <footer className="splash-foot">
        <div>
          <span>
            © LifeStory · Built by{' '}
            <a href="https://digitalrain.dev">Digital Rain</a>
          </span>
          <a href="/about">About LifeStory</a>
          <button onClick={() => show('privacy')}>Privacy</button>
        </div>
        <a href="/privacy#owner">Contact the host</a>
      </footer>
      {panel === 'film' ? (
        <Modal title="Seven Minutes Fast" wide close={() => show(null)}>
          <div className="launch-film">
            <video
              controls
              autoPlay
              playsInline
              aria-label="Seven Minutes Fast, with English captions and a bilingual transcript"
              poster="/ah-ling/shop.webp"
            >
              <source
                media="(max-width:620px) and (orientation:portrait)"
                src="/ah-ling/portrait.mp4"
                type="video/mp4"
              />
              <source src="/ah-ling/film.mp4" type="video/mp4" />
            </video>
            <div>
              <a className="text-action" href="/preview/blue.html">
                Hear Ah Ling’s voice notes <ArrowRight />
              </a>
              <div className="home-only">
                <ShareWithFamily />
              </div>
              <a className="button primary film-only" href="/demo">
                Try the album demo <ArrowRight />
              </a>
            </div>
            <details>
              <summary>
                Read the film transcript · <span lang="zh-Hant">睇對白</span>
              </summary>
              <p>
                <strong>Ah Ling</strong>　Yan, look at this one. That’s me in
                red. Look how hard Grandpa’s laughing… See that clock up there?
                I’d set it seven minutes fast. I really thought he didn’t know.
              </p>
              <p lang="yue-Hant">
                阿欣呀，你睇吓呢張相吖。嗱，著紅衫嗰個係我嚟㗎。你睇吓你公公笑到……見唔見到上面嗰個鐘呀？我偷偷哋較快咗七分鐘。我嗰陣真係以為佢唔知㗎。
              </p>
              <p>
                <strong>Dad’s cassette</strong>　Morning, Ah Ling. It’s Dad. You
                asked if the clock still runs seven minutes fast. It does. I
                haven’t fixed it. I’ll let you do it when you come home.
              </p>
              <p lang="yue-Hant">
                阿玲，早晨呀。係老豆呀。你問舖頭個鐘仲係咪行快咗七分鐘？係呀。我冇較返正呀。等你返嚟較啦。
              </p>
              <p>
                <strong>Ah Ling, forty years later</strong>　He said, “Play it
                again, Grandma. I want to hear him say your name.”
              </p>
              <p lang="yue-Hant">
                佢話，婆婆，播多次吖。我想聽多次佢叫你個名。
              </p>
              <p>
                <strong>Dad’s cassette, played again</strong>　Morning, Ah Ling.
                It’s Dad.
              </p>
              <p lang="yue-Hant">阿玲，早晨呀。係老豆呀。</p>
            </details>
          </div>
        </Modal>
      ) : panel === 'privacy' ? (
        <Modal title="Privacy" close={() => show(null)}>
          <Privacy waitlist={waitlist} contact={contact} />
        </Modal>
      ) : null}
    </div>
  )
}
