export type XY = { x: number; y: number }
export type Camera = XY & { zoom: number }
export type Size = { width: number; height: number }
export const atlas = (local: boolean) =>
    local
        ? { x: -750, y: -710, w: 3072, h: 2816, min: 0.3, max: 5.5 }
        : { x: 0, y: 0, w: 1440, h: 900, min: 0.86, max: 4 }
export const initial = (local: boolean): Camera => ({ x: 720, y: 450, zoom: local ? 1 : 1.05 })
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
export const base = ({ width, height }: Size) => Math.max(width / 1440, height / 900) || 1
export function bounds(c: Camera, s: Size, local: boolean, tilt = 1): Camera {
    if (!valid(c)) c = initial(local)
    if (s.width <= 0 || s.height <= 0) return c
    const a = atlas(local),
        zoom = clamp(c.zoom, a.min, a.max),
        scale = base(s) * zoom
    // A small margin keeps edge labels reachable even at the overview level.
    const mx = Math.min(a.w * 0.43, (s.width * 0.34) / scale),
        my = Math.min(a.h * 0.43, (s.height * 0.34) / (scale * tilt))
    return { zoom, x: clamp(c.x, a.x + mx, a.x + a.w - mx), y: clamp(c.y, a.y + my, a.y + a.h - my) }
}
export function pan(c: Camera, d: XY, s: Size, local: boolean, tilt = 1) {
    const k = base(s) * c.zoom
    return bounds({ ...c, x: c.x - d.x / k, y: c.y - d.y / (k * tilt) }, s, local, tilt)
}
export function zoomAt(c: Camera, z: number, p: XY, s: Size, local: boolean, tilt = 1) {
    const zoom = clamp(z, atlas(local).min, atlas(local).max)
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
