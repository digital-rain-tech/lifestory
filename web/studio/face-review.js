// The review works with supplied fictional crops. It has no access to private albums.
export function makeReview(album, family) {
  // Sample face detections. IDs belong to a specific spot in a print, never to a person.
  // The sample intentionally includes three bad matches and one uncertain face.
  const spots = album.flatMap((photo) =>
    Object.entries(photo.faces).map(([person, crop], i) => ({
      id: photo.id + '-' + i,
      photo,
      crop,
      person,
    })),
  )
  const mistaken = new Map([
    ['shop-0', 'mum'],
    ['tape-0', 'mum'],
    ['reunion-1', 'ling'],
  ])
  const startPortrait = { mum: 'shop-0', ling: 'return-0' }
  const fresh = () => ({
    choices: { 'travel-0': null },
    unsure: { 'travel-0': ['mum', 'ling'] },
    portraits: {},
    added: [],
  })

  // A human decision takes priority, including an explicit "unknown". A later set
  // of suggestions can never relabel these spots or use a rejected face as a cover.
  function indexFaces(state, suggestions = mistaken) {
    return [
      ...spots,
      ...state.added.map((item) => ({
        id: item.id,
        photo: album.find((p) => p.id === item.photo),
        crop: item.crop,
        person: null,
      })),
    ]
      .map((spot) => {
        const decided = Object.hasOwn(state.choices, spot.id)
        return {
          ...spot,
          person: decided
            ? state.choices[spot.id]
            : (suggestions.get(spot.id) ?? spot.person),
          confirmed: decided || !suggestions.has(spot.id),
        }
      })
      .sort((a, b) => a.photo.year - b.photo.year)
  }
  function cover(state, person, all = indexFaces(state)) {
    const faces = all.filter((face) => face.person === person && face.crop)
    const id = state.portraits[person] ?? startPortrait[person]
    return faces.find((f) => f.id === id) || faces.find((f) => f.confirmed)
  }
  function choosePortrait(state, person, id) {
    const face = indexFaces(state).find((f) => f.id === id)
    if (!face?.crop || face.person !== person)
      throw Error('Pick a current portrait.')
    return {
      ...state,
      choices: { ...state.choices, [id]: person },
      portraits: { ...state.portraits, [person]: id },
    }
  }

  /** @param {string[] | null} [pair] */
  function correct(state, changes, pair = null) {
    const before = indexFaces(state)
    const next = structuredClone(state)
    const seen = new Set()
    for (const { id, from, to } of changes) {
      const face = before.find((f) => f.id === id)
      if (
        !face ||
        face.person !== from ||
        (from === to && !state.unsure[id] && !pair) ||
        seen.has(id) ||
        (to !== null && !Object.hasOwn(family, to))
      )
        throw Error('Review this face again.')
      if (pair) {
        if (
          to !== null ||
          pair.length !== 2 ||
          new Set(pair).size !== 2 ||
          !pair.every((p) => Object.hasOwn(family, p))
        )
          throw Error('Choose two people.')
        next.unsure[id] = [...pair]
      } else delete next.unsure[id]
      seen.add(id)
      next.choices[id] = to
      if (from && cover(state, from, before)?.id === id) {
        // Never fall back to the bad example portrait after it is removed.
        next.portraits[from] = ''
      }
    }
    const after = indexFaces(next)
    for (const { from } of changes) {
      if (from && next.portraits[from] === '')
        next.portraits[from] = cover(next, from, after)?.id ?? ''
    }
    return next
  }

  function placeFace(state, photo, person, crop) {
    if (!album.includes(photo) || !Object.hasOwn(family, person))
      throw Error('Choose an album photo and person.')
    if (
      !Array.isArray(crop) ||
      crop.length !== 3 ||
      !crop.every(Number.isFinite) ||
      crop[0] < 0 ||
      crop[0] > 1 ||
      crop[1] < 0 ||
      crop[1] > 1 ||
      crop[2] < 1.5 ||
      crop[2] > 10
    )
      throw Error('Choose a point in this photo.')
    const id = 'added-' + state.added.length
    return {
      ...state,
      added: [...state.added, { id, photo: photo.id, crop: [...crop] }],
      choices: { ...state.choices, [id]: person },
    }
  }

  return { indexFaces, fresh, cover, choosePortrait, correct, placeFace }
}
