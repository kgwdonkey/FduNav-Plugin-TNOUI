import { mobile } from './mobile'
import { createContext, useContext, useRef, useLayoutEffect, type ReactNode } from 'react'
import { Icon } from './ui'
import { workArea, panelSize, panelAnchor, placePanel, type Anchor, type PanelSize } from './floating'

type WindowState = { full: boolean; change: (value: boolean) => void; positions: Map<string, Anchor> }
export const Windows = createContext<WindowState | null>(null)

// The map and native application frame stay in place. Only the client of
// this title bar moves, without remounting forms or sibling plugin layers.
export function Panel({
    title,
    close,
    children,
    extra,
    kind,
    id,
    size = 'regular',
    closeName = '关闭面板',
    label,
    role
}: {
    title: string
    close?: () => void
    children: ReactNode
    extra?: ReactNode
    kind: string
    id: string
    size?: PanelSize
    closeName?: string
    label?: string
    role?: 'search'
}) {
    const { full, change, positions } = useContext(Windows)!
    const sheet = mobile && id === 'place'
    const swipe = useRef<{ id: number; x: number; y: number } | null>(null)
    const panel = useRef<HTMLElement>(null)
    const handle = useRef<HTMLDivElement>(null)
    function cancelSwipe(e: { pointerId: number }) {
        if (swipe.current?.id === e.pointerId) swipe.current = null
    }
    useLayoutEffect(() => {
        if (!sheet) return
        const cancel = () => {
            swipe.current = null
        }
        window.addEventListener('resize', cancel)
        window.addEventListener('blur', cancel)
        document.addEventListener('visibilitychange', cancel)
        return () => {
            cancel()
            window.removeEventListener('resize', cancel)
            window.removeEventListener('blur', cancel)
            document.removeEventListener('visibilitychange', cancel)
        }
    }, [sheet, full, title])
    useLayoutEffect(() => {
        // In the WebView, CSS owns the available height including keyboard resizes.
        if (mobile) return
        const node = panel.current!,
            bar = handle.current!
        const root = node.closest<HTMLElement>('.tn-app')!
        const head = root.querySelector<HTMLElement>('.tn-top')!
        let area = workArea(root.clientWidth, root.clientHeight, head.offsetHeight)
        let drag: { id: number; dx: number; dy: number } | undefined
        let width = 0,
            height = 0
        const measure = () => {
            area = workArea(root.clientWidth, root.clientHeight, head.offsetHeight)
            const limits = full ? area : panelSize(area, size)
            node.style.width = limits.width + 'px'
            node.style.maxHeight = limits.height + 'px'
            node.style.setProperty('--panel-height', limits.height + 'px')
            node.style.height = !full && size === 'short' ? 'auto' : limits.height + 'px'
            width = node.offsetWidth
            height = node.offsetHeight
        }
        function paint(pos: Anchor) {
            const next = placePanel(area, width, height, pos)
            const left = next.left + 'px',
                top = next.top + 'px'
            if (node.style.left === left && node.style.top === top) return
            node.style.left = left
            node.style.top = top
            node.dispatchEvent(new Event('tn-panel-move'))
        }
        function arrange() {
            if (!root.clientWidth || !root.clientHeight) {
                finish()
                return
            }
            measure()
            const pad = area.width < 600 ? 6 : 12
            const start = panelAnchor(
                area,
                width,
                height,
                id === 'search' || id === 'card'
                    ? area.width - width - pad
                    : size === 'regular'
                      ? (area.width - width) / 2
                      : pad,
                id === 'place' || id === 'campus'
                    ? area.top + area.height - height - pad
                    : size === 'regular'
                      ? area.top + (area.height - height) * 0.42
                      : area.top + pad
            )
            paint(full ? { x: 0, y: 0 } : (positions.get(id) ?? start))
        }
        function finish(e?: PointerEvent) {
            if (!drag || (e && e.pointerId !== drag.id)) return
            const key = drag.id
            drag = undefined
            delete node.dataset.dragging
            if (bar.hasPointerCapture(key)) bar.releasePointerCapture(key)
        }
        function reset() {
            finish()
            arrange()
        }
        function movable(e: MouseEvent) {
            return !(e.target as Element).closest('button,select,input,option,a,[role=button]')
        }
        function start(e: PointerEvent) {
            if (full || drag || !e.isPrimary || e.button !== 0 || !movable(e)) return
            e.preventDefault()
            measure()
            drag = { id: e.pointerId, dx: e.clientX - node.offsetLeft, dy: e.clientY - node.offsetTop }
            bar.setPointerCapture(e.pointerId)
            node.dataset.dragging = 'true'
        }
        function move(e: PointerEvent) {
            if (!drag || e.pointerId !== drag.id) return
            if (e.type === 'pointermove' && !(e.buttons & 1)) return finish(e)
            const next = panelAnchor(area, width, height, e.clientX - drag.dx, e.clientY - drag.dy)
            positions.set(id, next)
            paint(next)
        }
        function up(e: PointerEvent) {
            move(e)
            finish(e)
        }
        function dbl(e: MouseEvent) {
            if (movable(e)) {
                finish()
                change(!full)
            }
        }
        function blur() {
            finish()
        }
        arrange()
        const observer = new ResizeObserver(arrange)
        observer.observe(root)
        observer.observe(head)
        if (size === 'short') observer.observe(node)
        bar.addEventListener('pointerdown', start)
        bar.addEventListener('pointermove', move)
        bar.addEventListener('pointerup', up)
        bar.addEventListener('pointercancel', finish)
        bar.addEventListener('lostpointercapture', finish)
        bar.addEventListener('dblclick', dbl)
        window.addEventListener('blur', blur)
        document.addEventListener('visibilitychange', blur)
        window.addEventListener('resize', reset)
        return () => {
            finish()
            observer.disconnect()
            bar.removeEventListener('pointerdown', start)
            bar.removeEventListener('pointermove', move)
            bar.removeEventListener('pointerup', up)
            bar.removeEventListener('pointercancel', finish)
            bar.removeEventListener('lostpointercapture', finish)
            bar.removeEventListener('dblclick', dbl)
            window.removeEventListener('blur', blur)
            document.removeEventListener('visibilitychange', blur)
            window.removeEventListener('resize', reset)
        }
    }, [id, size, full, change, positions])
    const action = sheet ? (full ? '收起地点详情' : '展开地点详情') : full ? '还原小窗' : '最大化面板'
    return (
        <section
            className={'tn-panel tn-floating ' + kind}
            data-window={id}
            data-full={full}
            data-size={size}
            aria-label={label ?? title}
            role={role}
            ref={panel}
        >
            <div
                className="tn-heading"
                ref={handle}
                title={mobile ? undefined : full ? '双击标题栏还原' : '拖动标题栏移动，双击最大化'}
                onPointerDown={(e) => {
                    if (!sheet || !e.isPrimary || (e.target as Element).closest('button')) return
                    swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
                    e.currentTarget.setPointerCapture(e.pointerId)
                }}
                onPointerCancel={cancelSwipe}
                onLostPointerCapture={cancelSwipe}
                onPointerUp={(e) => {
                    const start = swipe.current
                    if (!start || start.id !== e.pointerId) return
                    swipe.current = null
                    const dy = e.clientY - start.y
                    if (Math.abs(dy) < Math.max(36, Math.abs(e.clientX - start.x))) return
                    if (dy > 0 && !full) close?.()
                    else change(dy < 0)
                }}
            >
                {!mobile && (
                    <span className="tn-grabber" aria-hidden="true">
                        <Icon name="grip" />
                    </span>
                )}
                <strong title={title}>{title}</strong>
                {extra}
                <span className="tn-bar-space" />
                {(!mobile || sheet) && (
                    <button
                        type="button"
                        className="tn-fit"
                        onClick={() => change(!full)}
                        title={action}
                        aria-label={action}
                        aria-pressed={full}
                    >
                        {sheet ? full ? '收起' : '展开' : <Icon name={full ? 'restore' : 'maximize'} />}
                    </button>
                )}
                {close && (
                    <button
                        type="button"
                        className="tn-dismiss"
                        aria-label={closeName}
                        title={closeName}
                        onClick={close}
                    >
                        <Icon name="close" />
                    </button>
                )}
            </div>
            {children}
        </section>
    )
}
