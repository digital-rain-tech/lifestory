import type { NextRequest } from 'next/server'
import { denied, withAlbum } from '@/lib/access'
import { json, handle } from '@/lib/http'
import { InputError, uuid } from '@/lib/model'
import type { Revision } from '@/lib/shared-facts'

export const GET = (req: NextRequest) =>
  handle(async () => {
    const revisions = await withAlbum(req, async ({ sql, actor }) => {
      if (actor.kind !== 'family') throw denied()
      const photo = uuid.parse(req.nextUrl.searchParams.get('photo'))
      const [found] =
        await sql`select 1 from lifestory.photos where album_id=${actor.space} and id=${photo}`
      if (!found) throw new InputError('This photo is no longer here.', 404)
      return sql<
        Revision[]
      >`select field,version,based_on,kind,before,value,author,created_at
        from lifestory.photo_revisions where album_id=${actor.space} and photo_id=${photo}
        order by created_at desc,version desc,field`
    })
    return json({ revisions })
  })
