import { useMemo } from 'react'
import { paths, streets, roadLabels, roadByName } from './roads'
import type { Place } from './model'
import type { Nav } from './ui'

export function Streets({
    atlas,
    k,
    labels,
    pins,
    selected,
    hover,
    enabled,
    select
}: {
    atlas: { x: number; y: number; w: number; h: number }
    k: number
    labels: boolean
    pins: Place[]
    selected: string
    hover?: string
    enabled: boolean
    select: (name: string) => void
}) {
    const roads = useMemo(() => roadLabels(k, pins, selected), [k, pins, selected])
    const active = roadByName.get(selected),
        over = roadByName.get(hover ?? '')
    return (
        <>
            <svg
                className="tn-streets"
                aria-hidden="true"
                width={atlas.w}
                height={atlas.h}
                viewBox={[atlas.x, atlas.y, atlas.w, atlas.h].join(' ')}
                style={{ transform: 'scale(' + k + ')' }}
            >
                {k >= 0.7 && <path d={paths} className="tn-lanes" />}
                {streets.map((s) => (
                    <path key={s.name} d={s.line} data-level={s.level} />
                ))}
                {over && over !== active && <path className="tn-road-over" d={over.line} />}
                {active && (
                    <>
                        <path className="tn-road-case" d={active.line} />
                        <path className="tn-road-active" d={active.line} />
                    </>
                )}
            </svg>
            {labels &&
                roads.map((r) => (
                    <button
                        type="button"
                        className="tn-road-name"
                        key={r.name}
                        aria-label={r.name}
                        tabIndex={enabled ? 0 : -1}
                        aria-pressed={selected === r.name}
                        style={{
                            left: (r.x - atlas.x) * k,
                            top: (r.y - atlas.y) * k,
                            transform: 'translate(-50%,-50%) rotate(' + r.angle + 'deg)'
                        }}
                        onClick={() => select(selected === r.name ? '' : r.name)}
                    >
                        {r.name}
                    </button>
                ))}
        </>
    )
}
export function NearRoad({ name, nav }: { name: string; nav: Nav }) {
    const road = roadByName.get(name)
    if (!road) return null
    return (
        <div className="tn-road-near">
            <b>沿路地标</b>
            <div>
                {road.near.map((s) => (
                    <button key={s} type="button" onClick={() => nav.locate(s, true)}>
                        {s}
                    </button>
                ))}
            </div>
            <small>仅标示校内路段，地标按地图距离选取。</small>
        </div>
    )
}
