import { origin } from './auth'

// Only metadata has a local fallback at build time. Private requests use origin().
export const site = process.env.LIFESTORY_ORIGIN
  ? origin()
  : 'http://127.0.0.1:3187'
export const publicPages = ['/', '/about', '/privacy']
