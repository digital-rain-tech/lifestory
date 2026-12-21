'use client'
import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import type { FarewellSummary } from '@/lib/farewell'
import type { Album } from '@/lib/model'
import { Alert, count, failure, request } from './common'

function fileSize(bytes: number) {
  if (bytes < 1000000) return Math.ceil(bytes / 1000) + ' KB'
  return bytes < 1000000000
    ? (bytes / 1000000).toFixed(1) + ' MB'
    : (bytes / 1000000000).toFixed(1) + ' GB'
}

export function FarewellDownload({ album }: { album: Album }) {
  const [summary, setSummary] = useState<FarewellSummary | null>(null)
  const [error, setError] = useState('')
  const [started, setStarted] = useState(false)
  const href = '/api/album/download?space=' + album.id
  const actor = album.id + '/' + (album.access.member ?? 'owner')
  useEffect(() => {
    const controller = new AbortController()
    request<FarewellSummary>(href + '&summary=1', {
      signal: controller.signal,
      headers: { 'x-album-actor': actor },
    })
      .then(setSummary)
      .catch((e) => {
        if (!controller.signal.aborted) setError(failure(e))
      })
    return () => controller.abort()
  }, [actor, href])
  if (error) return <Alert error={error} />
  if (!summary) return <p role="status">Checking all years…</p>
  return (
    <div className="stack farewell-download">
      <div className="download-summary">
        <h3>{summary.title}</h3>
        <p>
          All years{summary.bytes > 0 && ' · about ' + fileSize(summary.bytes)}
        </p>
        <p>
          {[
            count(summary.photos, 'photo'),
            count(summary.messages, 'message'),
            count(summary.recordings, 'recording'),
            count(summary.videos, 'video'),
          ]
            .map((label) => label.replace(' ', '\u00a0'))
            .join(' · ')}
        </p>
      </div>
      <p>
        Share the ZIP privately. Anyone with the file can open it without
        signing in. Original photos may include location data.
      </p>
      <a
        className="button primary"
        href={href}
        download
        onClick={() => setStarted(true)}
      >
        <Download />
        Download ZIP
      </a>
      {started && (
        <p className="hint" role="status">
          Check your browser’s downloads. Open the copy before sharing. If the
          download stops or the album changes, refresh and try again.
        </p>
      )}
      <div>
        <h3>How to open it</h3>
        <p>
          Unzip the file, then open <strong>index.html</strong> on a computer.
          Keep the folders together so the photos and recordings work.
        </p>
        <p>
          On a phone, you can also open <strong>messages.txt</strong> and the
          media folders.
        </p>
      </div>
    </div>
  )
}
