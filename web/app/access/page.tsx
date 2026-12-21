export const dynamic = 'force-dynamic'
import { mailReady, waitlistEnabled } from '@/lib/mail'
import Link from 'next/link'
import { Logo } from '@/components/common'
import AccessForm from './request'
import styles from './access.module.css'

export const metadata = {
  title: 'Try LifeStory',
  description: 'Request a one-time link to the full LifeStory demo.',
  robots: { index: false, follow: false },
}

export default function Access() {
  return (
    <main className={styles.access}>
      <div>
        <Link className={styles.home} href="/" aria-label="LifeStory home">
          <Logo />
        </Link>
        <AccessForm ready={mailReady()} waitlist={waitlistEnabled()} />
        <a className={styles.story} href="/preview/blue.html">
          {mailReady()
            ? 'Hear Ah Ling’s voice notes without email'
            : 'Hear Ah Ling’s voice notes now'}
        </a>
      </div>
    </main>
  )
}
