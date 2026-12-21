import { z } from 'zod'
import { clean } from './model'
import { preparePhoto } from '../studio/metadata.js'

const field = z.enum([
  'title',
  'taken',
  'place',
  'digitized',
  'caption',
  'person',
])
export const photoDraftSchema = z.strictObject({
  preserve: z.array(field).max(6).optional(),
  proposals: z
    .array(
      z.strictObject({
        field,
        value: clean(400).nonempty(),
        source: z.enum([
          'inscription',
          'relative',
          'caption',
          'transcript',
          'copy',
          'file',
        ]),
        quote: clean(600).nonempty(),
      }),
    )
    .min(1)
    .max(20),
})

export function photoDraft(input: z.infer<typeof photoDraftSchema>) {
  return preparePhoto(input.proposals, input.preserve)
}
