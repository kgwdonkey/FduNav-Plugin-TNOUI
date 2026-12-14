export type Limits = { left: number; top: number; right: number; bottom: number }
// Signed screen displacement per second. Dwell and acceleration are handled by
// the map so the same rule works with a captured pointer and ordinary hovering.
export function edgeSpeed(x: number, y: number, r: Limits) {
    const width = Math.max(0, r.right - r.left),
        height = Math.max(0, r.bottom - r.top)
    if (width < 42 || height < 42) return { x: 0, y: 0 }
    // Start before the pointer reaches the frame. Scale down on very narrow
    // viewports so opposing activation zones never meet in the middle.
    const size = Math.min(width, height)
    const band = Math.min(84, size * 0.24, Math.max(48, size * 0.1))
    const speed = (distance: number) => {
        const depth = Math.max(0, 1 - Math.max(distance, 0) / band)
        return Math.min(1, depth * 7) * (0.27 + 0.73 * depth)
    }
    const dx = speed(x - r.left) - speed(r.right - x)
    const dy = speed(y - r.top) - speed(r.bottom - y)
    const v = Math.min(840, Math.max(360, Math.hypot(width, height) * 0.52)) / Math.max(1, Math.hypot(dx, dy))
    return { x: v * dx, y: v * dy }
}
