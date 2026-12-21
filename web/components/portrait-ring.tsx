'use client'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, List, Plus } from 'lucide-react'
import type { Kin, Kinship } from '@/lib/kinship'
import { center, ringLayout } from '@/lib/rings'
import { count } from './common'

type Props = {
  entry: Kin
  index: Kinship
  showList: () => void
  edit?: () => void
  portrait: (id: string) => ReactNode
  href: (id: string, own: boolean) => string
  label?: (id: string) => string
  onChoose?: (id: string, own: boolean) => void
  centerTitle?: string
}

export function PortraitRing({
  entry,
  index,
  showList,
  edit,
  portrait,
  href,
  label,
  onChoose,
  centerTitle,
}: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, measure] = useState(0)
  const [offset, move] = useState({ id: entry.person.id, page: 0 })
  const page = offset.id === entry.person.id ? offset.page : 0
  useLayoutEffect(() => {
    const wheel = ref.current!
    measure(wheel.clientWidth)
    const observer = new ResizeObserver(([box]) =>
      measure(Math.round(box.contentRect.width)),
    )
    observer.observe(wheel)
    return () => observer.disconnect()
  }, [])
  // Reserve the square, then place the portraits at the measured size.
  // Animating from a zero-width phone layout briefly covers other names.
  if (!width)
    return (
      <section className="wheel-column">
        <div className="wheel" ref={ref} />
      </section>
    )
  const { nodes, pages, size, start, small, radius, two } = ringLayout(
    index,
    entry,
    page,
    width,
  )
  const relatives = entry.relatives.length
  const change = (dir: number) =>
    move({
      id: entry.person.id,
      page: (Math.floor(start / size) + pages + dir) % pages,
    })
  const kind = small ? 'compact' : two ? 'double' : 'single'
  return (
    <section
      aria-label={'Family of ' + entry.person.name}
      className="wheel-column"
    >
      <div
        className={'wheel ' + kind + (relatives ? '' : ' unlinked')}
        ref={ref}
      >
        <svg
          className="orbits"
          aria-hidden="true"
          viewBox="0 0 1000 1000"
          fill="none"
        >
          <g className="ring-leaves" strokeWidth="1.9">
            {[0, 90, 180, 270].map((angle) => (
              <g key={angle} transform={'rotate(' + angle + ' 500 500)'}>
                <path d="M545 54 Q684 62 809 149 M586 58 Q630 48 670 64 M675 79 Q724 80 756 101 M700 89 Q732 105 766 146" />
                {[
                  [612, 55, -18],
                  [637, 55, -2],
                  [685, 80, -8],
                  [705, 84, 0],
                  [731, 95, 8],
                  [726, 105, 60],
                  [747, 125, 73],
                  [768, 123, 30],
                  [792, 139, 17],
                ].map(([x, y, angle]) => (
                  <path
                    key={x}
                    transform={
                      'translate(' + x + ' ' + y + ') rotate(' + angle + ')'
                    }
                    d="M0 0Q26 -12 49 0Q21 9 0 0ZM0 0L39 0"
                    fill="currentColor"
                    fillOpacity=".11"
                  />
                ))}
              </g>
            ))}
          </g>
          <circle
            cx="500"
            cy="500"
            r="457"
            strokeDasharray="1 11"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="500" cy="500" r="445" opacity=".42" />
          <circle cx="500" cy="500" r={radius} />
          <circle cx="500" cy="500" r={two ? 406 : 175} opacity=".6" />
          {[0, 90, 180, 270].map((angle) => (
            <g key={angle} transform={'rotate(' + angle + ' 500 500)'}>
              <path
                d="M500 17 Q501 40 512 45 Q501 49 500 72 Q499 49 488 45 Q499 40 500 17Z"
                fill="currentColor"
                stroke="none"
              />
              <path
                d="M434 50 Q444 38 467 47 Q449 58 434 50Z M566 50 Q556 38 533 47 Q551 58 566 50Z"
                fill="currentColor"
                stroke="none"
              />
            </g>
          ))}
          {nodes.map((n) => (
            <line
              key={n.member.person.id}
              x1={n.origin.x}
              y1={n.origin.y}
              x2={n.x}
              y2={n.y}
              className={'twig' + (n.via ? ' outer' : '')}
            />
          ))}
        </svg>
        {[{ member: entry, role: '', via: undefined, ...center }, ...nodes].map(
          ({ member, role, via, x, y }) => {
            const own = member === entry
            const { person: p } = member
            const title = own
              ? (centerTitle ?? 'Open ' + p.name + '’s page')
              : p.name +
                ' · ' +
                role +
                ' of ' +
                (via?.person.name ?? entry.person.name)
            return (
              <a
                key={p.id}
                className={
                  'tree-node ' + (own ? 'core' : via ? 'outer' : 'direct')
                }
                href={href(p.id, own)}
                onClick={(event) => {
                  if (
                    onChoose &&
                    !event.metaKey &&
                    !event.ctrlKey &&
                    !event.shiftKey
                  ) {
                    event.preventDefault()
                    onChoose(p.id, own)
                  }
                }}
                style={{ left: x / 10 + '%', top: y / 10 + '%' }}
                aria-label={title}
                title={title}
              >
                {portrait(p.id)}
                <span className="plate">
                  <b>{label?.(p.id) ?? p.name}</b>
                  {!own && !via && <small>{role}</small>}
                </span>
              </a>
            )
          },
        )}
      </div>
      <div className="wheel-foot">
        {!relatives ? (
          edit && (
            <button className="button" onClick={edit}>
              <Plus />
              Add a relative
            </button>
          )
        ) : (
          <>
            {pages > 1 && (
              <button
                className="icon"
                onClick={() => change(-1)}
                aria-label="Previous relatives"
              >
                <ChevronLeft />
              </button>
            )}
            <button className="text-action" onClick={showList}>
              <List />
              {pages > 1
                ? start +
                  1 +
                  '–' +
                  (start + Math.min(size, relatives - start)) +
                  ' of ' +
                  relatives +
                  ' relatives'
                : count(relatives, 'relative')}
            </button>
            {pages > 1 && (
              <button
                className="icon"
                onClick={() => change(1)}
                aria-label="Next relatives"
              >
                <ChevronRight />
              </button>
            )}
            {pages === 1 && <span>Choose a portrait to explore.</span>}
          </>
        )}
      </div>
    </section>
  )
}
