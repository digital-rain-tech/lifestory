import { passageIssue } from './passage'

// All input times are milliseconds into the same source. A chapter is only
// a private preview. Never use a topic or a pause as consent to share.
export type VisitAnalysis = {
  source: string
  duration: number
  speech: number[][]
  lines: (number | string)[][]
  selection: {
    first: number
    last: number
    leftOut: number[]
  } | null
}

function ordered(regions: (number | string)[][], duration: number) {
  let end = 0
  return regions.every(([start, stop]) => {
    if (
      typeof start !== 'number' ||
      typeof stop !== 'number' ||
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(stop) ||
      start < end ||
      stop <= start ||
      stop > duration
    )
      return false
    end = stop
    return true
  })
}

export function storyPreview(source: string, analysis: VisitAnalysis) {
  const { duration, lines, speech, selection } = analysis
  if (
    !source ||
    source !== analysis.source ||
    !selection ||
    !Number.isSafeInteger(duration) ||
    duration <= 0 ||
    !ordered(lines, duration) ||
    !ordered(speech, duration)
  )
    return null
  const { first, last, leftOut } = selection
  const valid = (id: number) =>
    Number.isSafeInteger(id) && id >= 0 && id < lines.length
  if (
    !valid(first) ||
    !valid(last) ||
    first > last ||
    !Array.isArray(leftOut) ||
    leftOut.some((i) => !valid(i) || (i >= first && i <= last))
  )
    return null

  // Require a complete, contiguous partition, with an explicit omission on
  // both sides. Whole visits and uncertain boundaries stay with the recorder.
  const omitted = new Set(leftOut)
  if (
    !first ||
    last === lines.length - 1 ||
    lines.some(
      ([, , text], i) =>
        !omitted.has(i) &&
        (i < first || i > last || typeof text !== 'string' || !text.trim()),
    )
  )
    return null

  // A transcript can end early or start late. Only use silence when both
  // independent timing estimates leave room on BOTH sides of the boundary.
  function pause(before: number, after: number) {
    const windows = speech.slice(1).flatMap(([start], i) => {
      const left = Math.max(before, speech[i][1])
      const right = Math.min(after, start)
      return right - left >= 400 ? [Math.round((left + right) / 2)] : []
    })
    return windows.length === 1 ? windows[0] : null
  }
  const from = pause(Number(lines[first - 1][1]), Number(lines[first][0]))
  const to = pause(Number(lines[last][1]), Number(lines[last + 1][0]))
  if (
    from === null ||
    to === null ||
    passageIssue(from / 1000, to / 1000, duration / 1000)
  )
    return null
  if (!speech.some(([start, stop]) => start >= from && stop <= to)) return null
  return { from, to }
}
