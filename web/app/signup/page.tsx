import { waitlistEnabled } from '@/lib/mail'
import Consent from './consent'

export const dynamic = 'force-dynamic'
export default function Signup() {
  return <Consent ready={waitlistEnabled()} />
}
