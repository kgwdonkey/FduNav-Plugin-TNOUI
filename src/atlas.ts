import { withStops } from './stops.ts'
import hd from './atlas/handan.json' with { type: 'json' }
import jw from './atlas/jiangwan.json' with { type: 'json' }
import fl from './atlas/fenglin.json' with { type: 'json' }
import zj from './atlas/zhangjiang.json' with { type: 'json' }
import hdHeight from './atlas/handan-heights.json' with { type: 'json' }
import jwHeight from './atlas/jiangwan-heights.json' with { type: 'json' }
import flHeight from './atlas/fenglin-heights.json' with { type: 'json' }
import zjHeight from './atlas/zhangjiang-heights.json' with { type: 'json' }
import projected from './atlas/projections.json' with { type: 'json' }
import type { Camera } from './camera'
export const siteIds = ['handan', 'jiangwan', 'fenglin', 'zhangjiang'] as const
export type Site = (typeof siteIds)[number]
export type View = Site | 'city'
export const siteTitles: Record<Site, string> = {
    handan: '邯郸',
    jiangwan: '江湾',
    fenglin: '枫林',
    zhangjiang: '张江'
}
export type Place = {
    name: string
    label?: string
    layer?: import('./layers').Layer
    phase?: string
    nickname?: string
    x: number
    y: number
    zone: string
    kind: string
    aliases?: string
    outline?: number[]
    members?: number[][]
    gate?: boolean
    structure?: boolean
    ground?: boolean
    shared?: boolean
    hostName?: string
    onRoof?: boolean
    align?: 'right' | 'left' | 'compact'
    approx?: boolean
    id?: Site
    address?: string
    site?: Site
}
export type Street = Place & {
    line: string
    bounds: number[]
    placements: number[][]
    level: number
    near: string[]
}
type Survey = {
    places: Place[]
    streets: Street[]
    paths: string
    focus: Camera
    anchors: string[]
    major: string[]
    geo: { lon: number; lat: number; x: number; y: number; sx: number; sy: number }
    regions: Record<string, string[]>
}
export const surveys: Record<Site, Survey> = {
    handan: hd,
    jiangwan: jw as Survey,
    fenglin: fl,
    zhangjiang: zj
}
export const heights: Record<Site, Record<string, number>> = {
    handan: hdHeight,
    jiangwan: jwHeight,
    fenglin: flHeight,
    zhangjiang: zjHeight
}
export const isSite = (s: unknown): s is Site => siteIds.some((k) => k === s)
const anchors: Record<string, Partial<Place>> = projected.markers
const indexed = siteIds.map(
    (id) =>
        [
            id,
            {
                ...surveys[id],
                places: withStops(id, surveys[id].places).map((p) => {
                    const gate =
                        !!p.gate ||
                        (id !== 'handan' && p.kind === '出入口' && /(?:号门|校门|入口)$/.test(p.name))
                    return { ...p, ...anchors[p.name], site: id, gate }
                }),
                streets: surveys[id].streets
                    .map((s) => ({ ...s, site: id }))
                    .sort((a, b) => a.level - b.level)
            }
        ] as const
)
export const maps = Object.fromEntries(indexed) as Record<Site, Survey>
export function initialViews(): Record<View, Camera> {
    return {
        city: { x: 720, y: 450, zoom: 1.05 },
        handan: { ...hd.focus },
        jiangwan: { ...jw.focus },
        fenglin: { ...fl.focus },
        zhangjiang: { ...zj.focus }
    }
}
export function roofY(place: Place, air: boolean) {
    return air && !place.gate && place.site ? (heights[place.site][place.name] ?? 0) : 0
}

const contours: Record<'air' | 'plan', Record<string, number[][]>> = projected
export function footprint(p: Place, air: boolean): number[][] {
    return contours[air ? 'air' : 'plan'][p.name] ?? (p.outline ? [p.outline] : [])
}
// Match SVG's even-odd fill, leaving open courtyards and gaps selectable.
export function containsPoint(rings: number[][], x: number, y: number) {
    let inside = false
    for (const r of rings) {
        for (let j = r.length - 2, i = 0; i < r.length; j = i, i += 2) {
            const a = r[i],
                b = r[i + 1],
                c = r[j],
                d = r[j + 1]
            if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) inside = !inside
        }
    }
    return inside
}
export function mapScale(site: Site, k: number) {
    const { lat, sx } = maps[site].geo
    const ppm = (k * sx) / (111320 * Math.cos((lat * Math.PI) / 180))
    const metres = [500, 250, 200, 100, 50, 25, 20, 10, 5, 2, 1].find((d) => d * ppm <= 105) ?? 1
    return { metres, width: metres * ppm }
}

function campusBounds(site: Site) {
    const a = Object.values(maps[site].regions)
        .flat()
        .flatMap((p) => p.trim().split(/[ ,]+/).map(Number))
    const x = a.filter((_, i) => !(i % 2)),
        y = a.filter((_, i) => i % 2)
    const l = Math.min(...x) - 36,
        t = Math.min(...y) - 36
    return [l, t, Math.max(...x) + 36 - l, Math.max(...y) + 36 - t]
}
export const surveyBounds = Object.fromEntries(siteIds.map((id) => [id, campusBounds(id)])) as Record<
    Site,
    number[]
>
