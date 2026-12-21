import { mailReady, waitlistEnabled } from '@/lib/mail'
export const dynamic = 'force-dynamic'
import { site } from '@/lib/site'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, ChevronDown, LockKeyhole } from 'lucide-react'
import { Logo } from '@/components/common'
import { Introduction } from '@/components/about'
import styles from '@/components/about.module.css'

const title = 'What is LifeStory?'
const description =
  'Make a private family album or a farewell for a colleague. Keep photos, messages and voice notes together.'
const url = site + '/about'
export const metadata: Metadata = {
  title,
  description,
  robots: { index: false, follow: false },
  alternates: { canonical: url },
  openGraph: {
    title,
    description,
    url,
    siteName: 'LifeStory',
    locale: 'en',
    type: 'website',
    images: [
      {
        url: site + '/ah-ling/shop.webp',
        width: 1232,
        height: 928,
        alt: 'Ah Ling and her father in their watch shop, from a fictional family album.',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: [site + '/ah-ling/shop.webp'],
  },
}

export default function About() {
  return (
    <div className={styles.page}>
      <header>
        <Link href="/" prefetch={false} aria-label="LifeStory home">
          <Logo />
        </Link>
        <nav className={styles.headLinks}>
          <a className={'text-action ' + styles.demoLink} href="/demo">
            Try the demo
          </a>
          <a className="text-action" href="/album">
            <LockKeyhole /> Sign in
          </a>
        </nav>
      </header>
      <main>
        <h1>What is LifeStory?</h1>
        <Introduction>
          <details>
            <summary>
              What goes in a family story?
              <ChevronDown />
            </summary>
            <div>
              <p>
                Start with one detail. In Ah Ling’s story, a clock in her
                father’s shop runs seven minutes fast. A cassette tells us why
                he never set it right.
              </p>
              <p>You can record a voice first and add a picture later.</p>
            </div>
          </details>
        </Introduction>
        <section className={styles.next} aria-label="Try LifeStory">
          <h2>Try LifeStory</h2>
          <p>
            Tour Ah Ling’s fictional album without uploading anything.{' '}
            {mailReady()
              ? 'We can email you a link.'
              : 'Ask your host for a demo link.'}
          </p>
          <div>
            <a className="button primary" href="/demo">
              Try the demo <ArrowRight />
            </a>
            <Link
              href={waitlistEnabled() ? '/#waitlist' : '/#join'}
              prefetch={false}
              className="text-action"
            >
              {waitlistEnabled() ? 'Join the waitlist' : 'Run your own copy'}
            </Link>
          </div>
          <p className={styles.maker}>
            LifeStory is built by{' '}
            <a href="https://digitalrain.dev">Digital Rain</a>.
          </p>
        </section>
        <p className={styles.privacy}>
          <a className="text-action" href="/privacy">
            Read the privacy notice
          </a>
        </p>
      </main>
    </div>
  )
}
