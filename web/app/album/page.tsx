import { cookies } from 'next/headers'
import { cookieName, validSession, memberDevice } from '@/lib/auth'
import Library from '@/components/library'
import '../ring.css'
import './tree.css'
import './faces.css'
import './voices.css'
import './facts.css'

export const metadata = {
  title: 'Private album · LifeStory',
  robots: { index: false, follow: false },
}
export default async function AlbumPage() {
  const jar = await cookies()
  const cookie = jar.get(cookieName())?.value
  return (
    <Library signedIn={validSession(cookie) || Boolean(memberDevice(cookie))} />
  )
}
