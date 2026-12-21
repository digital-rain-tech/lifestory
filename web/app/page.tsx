import { mailReady, waitlistEnabled } from '@/lib/mail'
export const dynamic = 'force-dynamic'
import { site } from '@/lib/site'
import type { Metadata } from 'next'
import Teaser from '@/components/teaser'
import './splash.css'
const title = 'LifeStory · The stories behind your family photos'
const description =
  'Record your family telling the stories behind old photos. Keep their voices with the photos in a private LifeStory album.'
const shareTitle = 'Seven Minutes Fast · A LifeStory family film'
const shareDescription =
  'A daughter, her dad and a clock he never fixed. Watch the 42-second film and imagine hearing your own family tell the stories behind your photos.'
export const metadata: Metadata = {
  title,
  description,
  robots: { index: false, follow: false },
  alternates: { canonical: site + '/' },
  openGraph: {
    title: shareTitle,
    description: shareDescription,
    url: site + '/',
    siteName: 'LifeStory',
    locale: 'en',
    type: 'website',
    images: [
      {
        url: site + '/ah-ling/shop.webp',
        width: 1232,
        height: 928,
        alt: 'Ah Ling and her dad in the watch shop, an illustration from a fictional family album.',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: shareTitle,
    description: shareDescription,
    images: [site + '/ah-ling/shop.webp'],
  },
}
// Gives search results the site name "LifeStory" instead of the domain.
const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'LifeStory',
  url: site + '/',
}
export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <Teaser
        ready={mailReady()}
        waitlist={waitlistEnabled()}
        contact={process.env.LIFESTORY_CONTACT}
      />
    </>
  )
}
