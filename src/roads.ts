import { labelOn, roadTitle, type Layers } from './layers.ts'
import { maps, siteIds, type Site, type Street, roofY } from './atlas.ts'
export type { Street } from './atlas.ts'
import type { Place } from './model'
export const streets = maps.handan.streets
export const paths = maps.handan.paths
export const roadByName = new Map(siteIds.flatMap((id) => maps[id].streets).map((s) => [s.name, s]))
export type MapPin = Place & {
    agendaBox?: { x: number; y: number; w: number; h: number }
    offsetY?: number
}
export type RoadLabel = { name: string; x: number; y: number; angle: number }
export function roadLabels(
    scale: number,
    pins: MapPin[],
    chosen: string,
    site: Site = 'handan',
    tilt = 1,
    layers?: Layers
) {
    // Work in scaled world space. Positions remain stable while panning.
    const busy = pins.map(
        (p) =>
            p.agendaBox ?? {
                x:
                    p.x * scale -
                    14 -
                    (p.align === 'left' ? Math.min((p.label || p.name).length, 10) * 14 : 0),
                y: (p.y - roofY(p, tilt !== 1)) * scale * tilt - 16,
                w: p.align === 'compact' ? 28 : 30 + Math.min((p.label || p.name).length, 10) * 14,
                h:
                    p.kind === '校车站' ||
                    p.kind === '场馆文化' ||
                    p.kind === '生活服务' ||
                    p.kind === '教学科研'
                        ? 50
                        : 32
            }
    )
    const focus = pins.find((p) => p.name === chosen)
    const result: RoadLabel[] = []
    for (const road of maps[site].streets) {
        const active = road.name === chosen
        if (layers && !active && !labelOn(road, layers)) continue
        if (!active && !layers?.individual[road.name] && scale < [0.63, 1.06, 1.75][road.level]) continue
        // When inspecting a gate, place adjoining street names near that gate.
        const placements = focus?.gate
            ? road.placements
                  .slice()
                  .sort(
                      (a, b) =>
                          Math.hypot(a[0] - focus.x, a[1] - focus.y) -
                          Math.hypot(b[0] - focus.x, b[1] - focus.y)
                  )
            : road.placements
        for (const [x, y, angle] of placements) {
            const rad = (angle * Math.PI) / 180,
                cos = Math.abs(Math.cos(rad)),
                sin = Math.abs(Math.sin(rad))
            const length = roadTitle(road, layers?.flags.nicknames ?? true).length * 13 + 14
            const w = cos * length + sin * 21 + 6,
                h = sin * length + cos * 21 + 6
            const left = x * scale - w / 2,
                top = y * scale * tilt - h / 2
            if (busy.some((b) => left < b.x + b.w && left + w > b.x && top < b.y + b.h && top + h > b.y))
                continue
            result.push({ name: road.name, x, y, angle })
            busy.push({ x: left, y: top, w, h })
            break
        }
        if ((active || layers?.individual[road.name] === true) && !result.some((l) => l.name === road.name)) {
            const [x, y, angle] = road.placements[0]
            result.push({ name: road.name, x, y, angle })
        }
    }
    return result
}

// Each M starts a separate polyline. Never bridge disconnected stretches
// when hit-testing at an intersection or at the campus boundary.
const makeSegments = (streets: Street[]) =>
    streets.map((road) => ({
        road,
        lines: road.line
            .split('M')
            .slice(1)
            .map((path) =>
                path
                    .trim()
                    .split(/\s+/)
                    .map((pair) => pair.split(',').map(Number))
            )
    }))
const segments = Object.fromEntries(siteIds.map((id) => [id, makeSegments(maps[id].streets)])) as Record<
    Site,
    ReturnType<typeof makeSegments>
>
export function roadAt(x: number, y: number, k: number, site: Site = 'handan'): Place | undefined {
    if (k < 0.62) return
    const radius = Math.min(6, Math.max(1.6, 4.5 / k))
    let closest: Place | undefined
    let best = radius * radius
    for (const { road, lines } of segments[site]) {
        const [l, t, r, b] = road.bounds
        if (x < l - radius || x > r + radius || y < t - radius || y > b + radius) continue
        for (const line of lines) {
            for (let i = 1; i < line.length; i++) {
                const [x0, y0] = line[i - 1]
                const dx = line[i][0] - x0,
                    dy = line[i][1] - y0
                const len = dx * dx + dy * dy
                if (!len) continue
                const fraction = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / len))
                const dist = (x - x0 - fraction * dx) ** 2 + (y - y0 - fraction * dy) ** 2
                if (dist < best) {
                    closest = road
                    best = dist
                }
            }
        }
    }
    return closest
}

// Lay out the gate names independently of their fixed map anchors. A label
// may move into another row, but its pin stays on the actual gate.
export function gateLabels(pins: Place[], k: number, ky: number) {
    const out = new Map<string, { dx: number; dy: number; right: boolean }>()
    const busy = pins.filter((p) => p.gate).map((p) => ({ x: p.x * k - 10, y: p.y * ky - 10, w: 20, h: 20 }))
    for (const p of pins) {
        if (!p.gate) continue
        const w = Math.ceil((p.label || p.name).length * 13.25 + 10)
        let found = false
        for (const dy of [0, -24, 24, -46, 46, -68, 68]) {
            for (const sign of [1, -1]) {
                const dx = sign * (dy ? 21 : 13) - (sign < 0 ? w : 0)
                const x = p.x * k + dx,
                    y = p.y * ky + dy - 11
                if (busy.some((b) => x < b.x + b.w && b.x < x + w && y < b.y + b.h && b.y < y + 22)) continue
                busy.push({ x, y, w, h: 22 })
                out.set(p.name, { dx, dy, right: sign === 1 })
                found = true
                break
            }
            if (found) break
        }
    }
    return out
}
