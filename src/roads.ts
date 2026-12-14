import data from './roads.json' with { type: 'json' }
import type { Place } from './model'
export type Street = (typeof data.streets)[number]
export const streets = data.streets.slice().sort((a, b) => a.level - b.level)
export const paths = data.paths
export const roadByName = new Map(streets.map((s) => [s.name, s]))
export type RoadLabel = { name: string; x: number; y: number; angle: number }
export function roadLabels(scale: number, pins: Place[], chosen: string) {
    // Work in scaled world space. Positions remain stable while panning.
    const busy = pins.map((p) => ({
        x: p.x * scale - 14,
        y: p.y * scale - 16,
        w: 30 + Math.min(p.name.length, 10) * 14,
        h: 50
    }))
    const result: RoadLabel[] = []
    for (const road of streets) {
        const active = road.name === chosen
        if (!active && scale < [0.63, 1.06, 1.75][road.level]) continue
        for (const [x, y, angle] of road.placements) {
            const rad = (angle * Math.PI) / 180,
                cos = Math.abs(Math.cos(rad)),
                sin = Math.abs(Math.sin(rad))
            const length = road.name.length * 13 + 14
            const w = cos * length + sin * 21 + 6,
                h = sin * length + cos * 21 + 6
            const left = x * scale - w / 2,
                top = y * scale - h / 2
            if (busy.some((b) => left < b.x + b.w && left + w > b.x && top < b.y + b.h && top + h > b.y))
                continue
            result.push({ name: road.name, x, y, angle })
            busy.push({ x: left, y: top, w, h })
            break
        }
        if (active && !result.some((l) => l.name === chosen)) {
            const [x, y, angle] = road.placements[0]
            result.push({ name: road.name, x, y, angle })
        }
    }
    return result
}

// Each M starts a separate polyline. Never bridge disconnected stretches
// when hit-testing at an intersection or at the campus boundary.
const segments = streets.map((road) => ({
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
export function roadAt(x: number, y: number, k: number): Place | undefined {
    if (k < 0.62) return
    const radius = Math.min(6, Math.max(1.6, 4.5 / k))
    let closest: Place | undefined
    let best = radius * radius
    for (const { road, lines } of segments) {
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
