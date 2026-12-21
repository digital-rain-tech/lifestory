import { orderChapters } from '@/lib/timeline'
import type { Album } from '@/lib/model'
export function ChapterChoice({
  album,
  value,
}: {
  album: Album
  value?: string | null
}) {
  if (album.kind !== 'workplace') return null
  return (
    <label>
      Role or chapter
      <select name="chapter_id" defaultValue={value || ''}>
        <option value="">No role assigned</option>
        {orderChapters(album.chapters).map((c) => (
          <option key={c.id} value={c.id}>
            {[c.title, c.period].filter(Boolean).join(' · ')}
          </option>
        ))}
      </select>
    </label>
  )
}
