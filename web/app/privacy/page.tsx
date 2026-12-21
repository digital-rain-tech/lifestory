export const dynamic = 'force-dynamic'
import { site } from '@/lib/site'
import { waitlistEnabled } from '@/lib/mail'
import type { Metadata } from 'next'
import Link from 'next/link'
import { LockKeyhole } from 'lucide-react'
import { Logo } from '@/components/common'
import Privacy from '@/components/privacy'
import styles from '@/components/about.module.css'

const title = 'Privacy · LifeStory'
const description =
  'Who can see a LifeStory album, where it is kept, how to remove something and what happens when you stop.'
const url = site + '/privacy'
export const metadata: Metadata = {
  title,
  description,
  robots: { index: false, follow: false },
  alternates: { canonical: url },
  openGraph: { title, description, url, siteName: 'LifeStory', locale: 'en' },
}

export default function PrivacyPage() {
  return (
    <div className={styles.page}>
      <header>
        <Link href="/" prefetch={false} aria-label="LifeStory home">
          <Logo />
        </Link>
        <a className="text-action" href="/album">
          <LockKeyhole /> Sign in
        </a>
      </header>
      <main>
        <h1>Privacy</h1>
        <Privacy
          heading="h2"
          waitlist={waitlistEnabled()}
          contact={process.env.LIFESTORY_CONTACT}
        />
      </main>
    </div>
  )
}
