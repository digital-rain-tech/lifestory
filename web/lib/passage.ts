export const maxPassageSeconds = 360

// Use elapsed minutes on the same scale as the audio player. Accept
// hours too, since some phones switch their clock format on long visits.
export function elapsed(text: string) {
  const value = text.trim()
  if (!/^(?:\d{1,3}:)?\d{1,4}:\d{2}(?:\.\d{1,3})?$/.test(value)) return NaN
  const fields = value.split(':').map(Number)
  if (fields.slice(1).some((x) => x >= 60)) return NaN
  return fields.reduce((s, x) => 60 * s + x, 0)
}

export function timeLabel(seconds: number) {
  const ms = Math.round(seconds * 1000)
  const fraction = String(ms % 1000)
    .padStart(3, '0')
    .replace(/0+$/, '')
  return (
    Math.floor(ms / 60000) +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    (fraction ? '.' + fraction : '')
  )
}

export function passageIssue(from: number, to: number, duration: number) {
  if (!Number.isFinite(duration) || duration <= 0)
    return 'Wait for the recording to open.'
  if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0)
    return 'Enter minutes and seconds, like 2:15.'
  if (to <= from) return 'Choose an end after the start.'
  if (to > duration + 0.0005) return 'Choose a time inside this recording.'
  if (to - from > maxPassageSeconds + 0.0005)
    return 'Choose up to six minutes. You can share another part later.'
  if (to - from < 0.5) return 'Choose at least half a second.'
  return ''
}
