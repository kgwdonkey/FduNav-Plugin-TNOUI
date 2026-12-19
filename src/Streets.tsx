import { roadTitle, type Layers } from './layers'
import { useMemo, type Ref } from 'react'
import { roadLabels, roadByName } from './roads'
import { maps, type Site } from './atlas'
import type { Place } from './model'
import { labelPosition } from './MapSurface'
import type { Nav } from './ui'

export function Streets({
    layerRef,
    atlas,
    site,
    tilt,
    k,
    labelK,
    labels,
    layers,
    pins,
    selected,
    hover,
    viewport,
    enabled,
    select
}: {
    layerRef: Ref<SVGSVGElement>
    atlas: { x: number; y: number; w: number; h: number }
    site: Site
    tilt: number
    k: number
    labelK: number
    labels: boolean
    layers: Layers
    pins: Place[]
    selected: string
    hover?: string
    viewport?: { x: number; y: number; width: number; height: number }
    enabled: boolean
    select: (name: string) => void
}) {
    const { paths, streets } = maps[site]
    const roads = useMemo(
        () => roadLabels(labelK, pins, selected, site, tilt, layers),
        [labelK, pins, selected, site, tilt, layers]
    )
    const active = roadByName.get(selected),
        over = roadByName.get(hover ?? '')
    // Keep all placements for collision checks, but only paint nearby labels.
    const visible = viewport
        ? roads.filter((r) => {
              const x = viewport.x + r.x * labelK
              const y = viewport.y + r.y * labelK * tilt
              return x >= -110 && x <= viewport.width + 110 && y >= -110 && y <= viewport.height + 110
          })
        : roads
    return (
        <>
            <svg
                ref={layerRef}
                className="tn-streets"
                aria-hidden="true"
                width={atlas.w}
                height={atlas.h}
                viewBox={[atlas.x, atlas.y, atlas.w, atlas.h].join(' ')}
                style={{ transform: 'scale(' + k + ',' + k * tilt + ')' }}
            >
                {layers.flags.traces && labelK >= 0.7 && <path d={paths} className="tn-lanes" />}
                {layers.flags.traces &&
                    streets.map((s) => <path key={s.name} d={s.line} data-level={s.level} />)}
                {over && over !== active && <path className="tn-road-over" d={over.line} />}
                {active && (
                    <>
                        <path className="tn-road-case" d={active.line} />
                        <path className="tn-road-active" d={active.line} />
                    </>
                )}
            </svg>
            {labels &&
                visible.map((r) => (
                    <button
                        type="button"
                        className="tn-road-name"
                        key={r.name}
                        aria-label={r.name}
                        tabIndex={enabled ? 0 : -1}
                        aria-pressed={selected === r.name}
                        style={{
                            ...labelPosition(r.x - atlas.x, r.y - atlas.y, atlas, k, tilt),
                            transform:
                                'translate(-50%,-50%) rotate(' +
                                (Math.atan(Math.tan((r.angle * Math.PI) / 180) * tilt) * 180) / Math.PI +
                                'deg)'
                        }}
                        onClick={() => select(selected === r.name ? '' : r.name)}
                    >
                        {roadTitle(roadByName.get(r.name)!, layers.flags.nicknames)}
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
