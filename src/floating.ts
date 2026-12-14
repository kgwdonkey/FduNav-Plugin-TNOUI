export type Anchor = { x: number; y: number }
export type PanelSize = 'regular' | 'column' | 'short'
export type Box = { left: number; top: number; width: number; height: number }
export function workArea(width: number, height: number, hud: number): Box {
    const top = Math.min(height, Math.max(0, hud))
    return { left: 0, top, width: Math.max(0, width), height: Math.max(0, height - top) }
}
export function panelSize(area: Box, kind: PanelSize) {
    const compact = kind !== 'regular'
    const pad = area.width < 600 ? 6 : 12
    const freeWidth = Math.max(0, area.width - pad * 2)
    const freeHeight = Math.max(0, area.height - pad * 2)
    const width = Math.round(
        Math.min(
            freeWidth,
            compact
                ? Math.min(422, Math.max(360, area.width * 0.32))
                : Math.min(1056, Math.max(704, area.width * 0.78))
        )
    )
    const height = Math.round(Math.min(freeHeight, Math.max(435, Math.min(782, area.height * 0.86))))
    return { width, height }
}
const clamp = (value: number, max: number) => Math.min(Math.max(0, max), Math.max(0, value))
export function placePanel(area: Box, width: number, height: number, pos: Anchor) {
    return {
        left: area.left + Math.round(clamp(pos.x, 1) * Math.max(0, area.width - width)),
        top: area.top + Math.round(clamp(pos.y, 1) * Math.max(0, area.height - height))
    }
}
export function panelAnchor(area: Box, width: number, height: number, left: number, top: number): Anchor {
    return {
        x: clamp((left - area.left) / Math.max(1, area.width - width), 1),
        y: clamp((top - area.top) / Math.max(1, area.height - height), 1)
    }
}
