import { accessCode, origin } from '../lib/auth'
console.log(
  'Open ' +
    origin() +
    '/album and paste this private sign-in code for the owner. It works for five minutes.\n\n' +
    accessCode() +
    '\n',
)
