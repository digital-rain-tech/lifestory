import type { Metadata } from 'next'
import '@fontsource-variable/dm-sans'
import '@fontsource/caveat/latin-500.css'
import '../public/preview/palette.css'
import './style.css'
import { site } from '@/lib/site'

export const metadata: Metadata = {
  metadataBase: new URL(site),
  applicationName: 'LifeStory',
  title: 'LifeStory · The stories behind family photos',
  description:
    'Remember family photos in the words of the people who were there.',
  robots: { index: false, follow: false },
}
export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>
        {children}
        <div className="source-offer" role="navigation" aria-label="Software">
          <a href="/lifestory-source.zip" download>
            Source code (AGPLv3)
          </a>
          <a href="/notices.txt">Licenses</a>
        </div>
      </body>
    </html>
  )
}
