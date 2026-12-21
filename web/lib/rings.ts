import type { Kin, Kinship, Relative } from './kinship'

export type Point = { x: number; y: number }
export type Node = Point & {
  member: Kin
  via?: Relative
  role: string
  angle: number
  origin: Point
}
export const center = { x: 500, y: 500 }
function polar(angle: number, radius: number) {
  const turn = (angle * Math.PI) / 180
  return { x: 500 + Math.sin(turn) * radius, y: 500 - Math.cos(turn) * radius }
}

// With one or two relatives keep parents above, children below, partners and
// siblings beside. Larger groups follow the same order around the circle.
const bearing = { parent: 0, partner: 90, child: 180, sibling: 270 }
function angleFor(group: Relative[], i: number) {
  if (group.length === 1) return bearing[group[0].role]
  if (group.length === 2) {
    if (group[0].role !== group[1].role) return bearing[group[i].role]
    return bearing[group[i].role] + (i === 0 ? -45 : 45)
  }
  const step = 360 / group.length
  const pair = group[0].role === group[1].role
  return bearing[group[0].role] + step * (i - (pair ? 0.5 : 0))
}
export function ringLayout(
  index: Kinship,
  focus: Kin,
  page: number,
  width: number,
) {
  const small = width < 540
  const size = width < 358 ? 4 : 6
  const pages = Math.max(1, Math.ceil(focus.relatives.length / size))
  const start = Math.min(page, pages - 1) * size
  const group = focus.relatives.slice(start, start + size)
  const shown = new Set([
    focus.person.id,
    ...focus.relatives.map((r) => r.person.id),
  ])
  const branches = group.map((r) =>
    index
      .get(r.person.id)!
      .relatives.filter((next) => !shown.has(next.person.id)),
  )
  const two = !small && branches.some((b) => b.length)
  const radius = two ? 235 : small ? 333 : 310
  const nodes: Node[] = group.map((r, i) => {
    const angle = angleFor(group, i)
    return {
      member: index.get(r.person.id)!,
      origin: center,
      role: r.role,
      angle,
      ...polar(angle, radius),
    }
  })
  // Place a second ring only when nameplates fit. Allocate one spot per
  // branch before a second one. Every relative is available by re-centering.
  if (two) {
    for (let n = 0; n < 3; n++) {
      branches.forEach((branch, i) => {
        const parent = nodes[i]
        const next = branch.find((r) => !shown.has(r.person.id))
        if (!next) return
        const offset = branch.length > 1 ? [-15, 15, 0][n] : 0
        const spread = Math.min(44, 180 / group.length)
        for (const delta of [offset, 0, 15, -15, 30, -30, 42, -42]) {
          if (Math.abs(delta) > spread) continue
          const angle = parent.angle + delta
          const at = polar(angle, 406)
          if (
            nodes.some(
              (other) =>
                Math.abs(other.x - at.x) < (other.via ? 156 : 171) &&
                Math.abs(other.y - at.y) < (other.via ? 144 : 168),
            )
          )
            continue
          nodes.push({
            member: index.get(next.person.id)!,
            origin: parent,
            angle,
            via: group[i],
            role: next.role,
            ...at,
          })
          shown.add(next.person.id)
          break
        }
      })
    }
  }
  return { nodes, pages, size, start, small, two, radius }
}
