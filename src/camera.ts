export type XY = { x: number; y: number }
export type Camera = XY & { zoom: number }
export type Size = { width: number; height: number; mobile?: boolean }
export const atlas = (local: boolean, size?: Size) =>
    local
        ? { x: -750, y: -710, w: 3072, h: 2816, min: size?.mobile ? 0.12 : 0.3, max: 5.5 }
        : { x: 0, y: 0, w: 1440, h: 900, min: size?.mobile ? 0.25 : 0.86, max: 4 }
export const initial = (local: boolean): Camera => ({ x: 720, y: 450, zoom: local ? 1 : 1.05 })
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
export const base = ({ width, height }: Size) => Math.max(width / 1440, height / 900) || 1

// The background and all marker anchors follow every sample. Only repeat
// collision checks when their previous placement no longer covers this view.
export const panBuffer = 48
export function needsPlacement(previous: Camera, next: Camera, size: Size, tilt: number) {
    const scale = base(size) * next.zoom
    return (
        Math.abs(next.zoom / previous.zoom - 1) >= 0.12 ||
        Math.abs(next.x - previous.x) * scale >= panBuffer ||
        Math.abs(next.y - previous.y) * scale * tilt >= panBuffer
    )
}

export type MapResolution = 'preview' | 'plate' | 'tiles'

// A small reversal near a resolution boundary should not discard a decoded
// plate and immediately fetch it again. Keep the original thresholds on load.
export function mapResolution(density: number, previous?: MapResolution): MapResolution {
    const tileThreshold = previous === 'tiles' ? 1.1 : previous ? 1.35 : 1.2
    const previewThreshold = previous === 'preview' ? 0.45 : previous ? 0.36 : 0.4
    if (density > tileThreshold) return 'tiles'
    return density <= previewThreshold ? 'preview' : 'plate'
}

export function bounds(c: Camera, s: Size, local: boolean, tilt = 1): Camera {
    if (!valid(c)) c = initial(local)
    if (s.width <= 0 || s.height <= 0) return c
    const a = atlas(local, s),
        zoom = clamp(c.zoom, a.min, a.max),
        scale = base(s) * zoom
    // A small margin keeps edge labels reachable even at the overview level.
    const mx = Math.min(a.w * (s.mobile ? 0.32 : 0.43), (s.width * 0.34) / scale),
        my = Math.min(a.h * 0.43, (s.height * 0.34) / (scale * tilt))
    return { zoom, x: clamp(c.x, a.x + mx, a.x + a.w - mx), y: clamp(c.y, a.y + my, a.y + a.h - my) }
}
export function pan(c: Camera, d: XY, s: Size, local: boolean, tilt = 1) {
    const k = base(s) * c.zoom
    return bounds({ ...c, x: c.x - d.x / k, y: c.y - d.y / (k * tilt) }, s, local, tilt)
}
export function zoomAt(c: Camera, z: number, p: XY, s: Size, local: boolean, tilt = 1) {
    const zoom = clamp(z, atlas(local, s).min, atlas(local, s).max)
    const shift = (1 / c.zoom - 1 / zoom) / base(s)
    return bounds(
        { zoom, x: c.x + (p.x - s.width / 2) * shift, y: c.y + ((p.y - s.height / 2) * shift) / tilt },
        s,
        local,
        tilt
    )
}
export function wheelPixels(delta: number, mode: number, height: number) {
    return clamp(delta * (mode === 1 ? 18 : mode === 2 ? height : 1), -240, 240)
}
export function valid(c: unknown): c is Camera {
    const a = c as Camera
    return !!a && [a.x, a.y, a.zoom].every(Number.isFinite) && a.zoom > 0
}

// Keep the world point between the fingers under their moving midpoint,
// including when the zoom reaches either atlas limit.
export function pinch(
    camera: Camera,
    from: [XY, XY],
    to: [XY, XY],
    size: Size,
    local: boolean,
    tilt = 1
): Camera {
    const distance = ([a, b]: [XY, XY]) => Math.max(8, Math.hypot(a.x - b.x, a.y - b.y))
    const mid = ([a, b]: [XY, XY]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
    const start = mid(from),
        end = mid(to)
    const zoom = clamp(
        (camera.zoom * distance(to)) / distance(from),
        atlas(local, size).min,
        atlas(local, size).max
    )
    const k = base(size)
    return bounds(
        {
            x: camera.x + ((start.x - size.width / 2) / camera.zoom - (end.x - size.width / 2) / zoom) / k,
            y:
                camera.y +
                ((start.y - size.height / 2) / camera.zoom - (end.y - size.height / 2) / zoom) / (k * tilt),
            zoom
        },
        size,
        local,
        tilt
    )
}

// Match the safe, unobstructed part of the mobile map. Short landscape
// screens dock the tool strips at the sides, portrait screens stack them.
export function fitMobileMap(
    [left, top, width, height]: number[],
    size: Size,
    local: boolean,
    tilt: number,
    agenda: boolean
): Camera {
    const sideways = size.width >= 568 && size.height <= 500
    const margin = sideways ? 105 : 26
    const above = sideways ? 70 : agenda && size.height > 540 ? 185 : 130
    const below = sideways ? 70 : 144
    const scale = Math.min(
        Math.max(1, size.width - margin * 2) / width,
        Math.max(1, size.height - above - below) / (height * tilt)
    )
    const limits = atlas(local, size)
    const zoom = clamp(scale / base(size), limits.min, limits.max)
    return bounds(
        {
            x: left + width / 2,
            y: top + height / 2 - (above - below) / (2 * base(size) * zoom * tilt),
            zoom
        },
        size,
        local,
        tilt
    )
}
